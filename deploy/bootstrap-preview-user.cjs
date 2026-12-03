const fs = require('fs');
const crypto = require('crypto');
require('/app/dist/init');
const db = require('/app/dist/config/mysql').default;
const { loadAllModel } = require('/app/dist/init/initDb');
const User = require('/app/dist/model/user.model').default;
const { ensurePublicId } = require('/app/dist/service/public-id');

(async () => {
  await db.authenticate();
  loadAllModel();
  require('/app/dist/model/relation');
  const file = '/var/lib/billd/preview-user.json';
  if (fs.existsSync(file)) {
    console.log('Preview credentials already exist; preserved.');
    return;
  }
  const credentials = { username: 'preview_user', password: crypto.randomBytes(9).toString('base64url') + '7a' };
  if (await User.findOne({ where: { username: credentials.username } })) throw Error('Preview username exists; preserved.');
  const user = await User.create({ ...credentials, status: 1, desc: '功能体验账号' });
  credentials.id = user.id;
  credentials.public_id = await ensurePublicId(user);
  fs.writeFileSync(file, JSON.stringify(credentials, null, 2), { mode: 0o600, flag: 'wx' });
  console.log('Normal preview user created without admin privileges or wallet credits.');
})().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => db.close());
