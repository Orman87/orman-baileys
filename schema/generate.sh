yarn pbjs -t static-module --no-beautify -w es6 --no-bundle --no-delimited --no-verify --no-comments -o ./index.js ./messages.proto;
yarn pbjs -t static-module --no-beautify -w es6 --no-bundle --no-delimited --no-verify ./messages.proto | yarn pbts --no-comments -o ./index.d.ts -;
node ./patch-imports.js
