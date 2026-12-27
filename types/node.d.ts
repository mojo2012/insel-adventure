/** What the type check of tests and tools (tests/tsconfig.json) has to know about Node.js. */
declare var process: any;
declare var Buffer: any;
declare var global: any;
declare var exports: any;
declare var __dirname: string;
declare var __filename: string;
/** Set where a file is started itself: require.main === module. */
declare namespace require { var main: any }
declare module "node:*";
declare module "playwright";
declare module "three/*";
