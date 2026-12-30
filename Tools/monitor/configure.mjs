import fs from 'node:fs';
const config = JSON.parse(fs.readFileSync(new URL('./wrangler.json',import.meta.url)));
const {D1_ID,ACCESS_ISSUER,ACCESS_AUD} = process.env;
if (!/^[a-f0-9-]{36}$/.test(D1_ID) || !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(ACCESS_ISSUER) ||
    !/^[a-zA-Z0-9_-]{16,128}$/.test(ACCESS_AUD)) throw Error('Missing or invalid D1_ID, ACCESS_ISSUER or ACCESS_AUD');
config.d1_databases[0].database_id = D1_ID;
config.vars={ACCESS_ISSUER,ACCESS_AUD};
fs.writeFileSync(new URL('./production.json',import.meta.url),JSON.stringify(config,null,2));
