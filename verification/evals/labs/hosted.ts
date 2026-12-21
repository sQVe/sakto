// A lab command answered by a service the runner keeps on the host: sends the arguments over the
// command's socket and replays the answer. Exit 2 means the service was unavailable.
import { connect } from 'node:net';

import { Option, Schema } from 'effect';

const unavailable = 2;

const decodeAnswer = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ exit: Schema.Int, stdout: Schema.String })),
);

const main = () => {
  const [name = '', ...args] = process.argv.slice(2);
  const socket = connect('/lab/host/' + name + '.sock');
  let answer = '';

  socket.setEncoding('utf8');

  socket.on('data', (chunk: string) => {
    answer += chunk;
  });

  socket.on('end', () => {
    Option.match(decodeAnswer(answer), {
      onNone: () => {
        process.stderr.write(name + ': unreadable answer from the service\n');
        process.exitCode = unavailable;
      },
      onSome: ({ exit, stdout }) => {
        process.stdout.write(stdout);
        process.exitCode = exit;
      },
    });
  });

  socket.on('error', (error) => {
    process.stderr.write(name + ': service unavailable: ' + error.message + '\n');
    process.exitCode = unavailable;
  });

  socket.end(JSON.stringify({ args }));
};

main();
