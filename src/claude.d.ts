// The Claude artifact runtime. Present only when doneby runs as a Claude artifact (check typeof claude first).
declare const claude: { use(capability: string): Promise<any> }
