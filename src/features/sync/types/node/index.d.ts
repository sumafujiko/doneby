// Shadows transitive @types/node (pulled by firebase -> protobufjs) during browser typechecking
// so DOM timers (setTimeout -> number) and tests/node.d.ts keep matching main's browser-only setup.
export {}
