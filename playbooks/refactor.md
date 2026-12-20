# Refactor

1. Before editing, name what is hard to understand in the current structure, such as having to read
   three places to see what changes a value. Identify the behavior to preserve and the checks that
   cover it. Where no check covers code you will move, add one and confirm it passes before you
   edit.
2. Restructure without changing behavior. Report bugs you find instead of fixing them.
3. Run the checks again and confirm behavior still matches.
4. Keep the refactoring only if behavior still matches and you can show what became easier to
   understand. Otherwise restore the original files and return what you tried and why you discarded
   it.
