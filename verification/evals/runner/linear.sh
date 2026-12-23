#!/bin/sh
# A simulated Linear CLI for live trials: linear.sh <real CLI> <state file> <arguments>. It logs
# every call and keeps tickets in the state file. Only help reaches the real CLI, without a login.
set -eu
real=$1 state=$2 body=$(mktemp)
shift 2
trap 'rm -f "$body"' EXIT
# One call at a time, so that parallel calls cannot overwrite each other.
exec 9>"$state.lock"
flock 9
previous='' help='' file=''
case ${1-} in help | markdown) help=yes ;; esac
for arg in "$@"; do
  case $arg in --help | -h | --version) help=yes ;; esac
  case $previous in --description-file) cat "$(echo "$arg" | sed 's|^-$|/dev/stdin|')" >"$body" ;; esac
  case $arg in --description-file=*) cat "${arg#*=}" >"$body" ;; esac
  if [ -f "$arg" ]; then file=$(realpath "$arg"); fi
  previous=$arg
done
result=$(jq --rawfile body "$body" --arg help "$help" --arg file "$file" '
  def long: {t: "title", d: "description", s: "state", p: "priority", a: "assignee", l: "label",
    j: "json", y: "yes"}[.] // .;
  def words: ascii_downcase | [scan("[a-z0-9]+")];
  def same($wanted; $actual): $wanted == null or ($wanted | words) == ($actual // "" | words);
  def brief: {identifier: .id, title, state: {name: .state}};
  def url: "https://linear.app/lab/issue/" + .id;

  # Splits the arguments into options and positionals. Options in the first test take no value.
  def parse: reduce .[] as $arg ({options: {}, rest: [], key: null};
    if .key then (if .key == "state" then .options.states += [$arg] else . end)
      | .options[.key] = $arg | .key = null
    elif $arg | test("^--?[a-z]") then
      ($arg | sub("^--?"; "") | split("=")) as [$name] | ($name | long) as $key
      | if $key | test("^(all-|include-|no-|clear-|public$|json$|yes$|search-comments$|dry-run$|unassign$|start$)") then .options[$key] = true
        elif $arg | test("^--[a-z-]+=") then .options[$key] = ($arg | sub("^[^=]*="; ""))
        else .key = $key end
    else .rest += [$arg] end);

  . as $state | (now | todate) as $now | $ARGS.positional as $args
  | ($args | parse) as {options: $o, rest: $rest}
  | def find: . as $reference
      | (first(tostring | scan("(?i)[a-z]+-[0-9]+")) // "" | ascii_upcase) as $id
      | first($state.issues[] | select(.id == $id)) // error("issue not found: \($reference)");
    def view: . as $issue | . + brief + {url: url,
      children: [$state.issues[] | select(.parent == $issue.id) | brief],
      relations: [$state.blocks[] | select(.[0] == $issue.id)
        | {type: "blocks", relatedIssue: (.[1] | find | brief)}],
      inverseRelations: [$state.blocks[] | select(.[1] == $issue.id)
        | {type: "blocks", issue: (.[0] | find | brief)}]};
    def fields: ($o | del(.json, .states, .["description-file"]))
      + (if $o["description-file"] then {description: $body} else {} end)
      + (if $o.parent then {parent: ($o.parent | find | .id)} else {} end);
    # Like the real search, a hit may share only one word with the query.
    def matches: . as $issue | ($o["all-teams"] or same($o.team // "ME"; .team))
      and ($o["include-archived"] or .archivedAt == null)
      and same($o.project; .project) and ($o.state == null or any($o.states // [$o.state] | .[]; same(.; $issue.state)))
      and .createdAt >= ($o["created-after"] // "")
      and ($o.search == null or (($o.search | words) - ($issue.title + " " + $issue.description
        | words) | length) < ($o.search | words | length));
    def run: ($rest[:2] | join(" ")) as $command
      | if $help != "" then {}
        elif $o["dry-run"] then {out: "Dry run: nothing was changed."}
        elif $command == "issue create" then
          ("ME-" + ([$state.issues[].id[3:] | tonumber] | max + 1 | tostring)) as $id
          | ({description: "", state: "Backlog", team: "ME"} + fields + {id: $id, createdAt: $now})
          | {issues: ($state.issues + [.]), out: url, loseNextCreate: false}
          + if $state.loseNextCreate then {error: "request timed out"} else {} end
        elif $command == "issue update" then ($rest[2] | find) as $old
          | {issues: [$state.issues[] | if .id == $old.id then . + fields else . end], out: $old | url}
        elif $command == "issue attach" or $command == "issue link" then ($rest[2] | find) as $old
          | (if $command == "issue link" then {url: $rest[3]}
              elif $file == "" then error("cannot read " + $rest[3])
              else {file: $file, public: ($o.public // false)} end) as $new
          | {issues: [$state.issues[] | if .id == $old.id then .attachments += [$new] else . end],
             out: $old | url}
        elif $command == "issue view" then {out: ($rest[2] | find | view)}
        elif $command == "issue url" then {out: ($rest[2] | find | url)}
        elif $command == "issue query" then {out: [$state.issues[] | select(matches) | view | del(.description)]}
        elif $rest[:3] == ["issue", "relation", "list"] then {out: ($rest[3] | find | view)}
        elif $rest[:3] == ["issue", "relation", "add"] and ($rest[4] | IN("blocks", "blocked-by")) then [$rest[3, 5] | find | .id] as $pair
          | {blocks: ($state.blocks + [if $rest[4] == "blocks" then $pair else $pair | reverse end])}
        elif $command == "team list" then {out: "ME  Lab\nAI  Agents"}
        elif $command == "project list" then {out: "Notes\nWebsite"}
        else error("not available here: " + ($args | join(" "))) end;
    (try run catch {error: .}) as $done
  | {state: ($state + ($done | del(.out, .error)) + {calls: ($state.calls + [{$args, error: $done.error}])}),
     out: ($done.out // ""), error: $done.error}' "$state" --args -- "$@")
echo "$result" | jq .state >"$state.tmp"
mv "$state.tmp" "$state"
if [ -n "$help" ]; then "$real" "$@"; exit; fi
echo "$result" | jq -r 'if .error then "error: " + .error + "\n" | halt_error(1) else .out end'
