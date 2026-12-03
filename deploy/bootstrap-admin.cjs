const fs = require('fs');
const crypto = require('crypto');
require('/app/dist/init');
const db = require('/app/dist/config/mysql').default;
const { loadAllModel } = require('/app/dist/init/initDb');
const User = require('/app/dist/model/user.model').default;
const Role = require('/app/dist/model/role.model').default;
const UserRole = require('/app/dist/model/userRole.model').default;

(async () => {
  await db.authenticate();
  loadAllModel();
  require('/app/dist/model/relation');
  const credentialsPath = '/var/lib/billd/initial-admin.json';
  if (fs.existsSync(credentialsPath)) {
    console.log('Initial admin credentials already exist; preserved.');
    return;
  }
  const credentials = { username: 'platform_admin', password: crypto.randomBytes(24).toString('base64url') };
  await db.transaction(async transaction => {
    const existing = await User.findOne({ where: { username: credentials.username }, transaction });
    if (existing) throw new Error('Admin username exists; refusing to change its password or grant permissions.');
    const user = await User.create({ ...credentials, status: 1 }, { transaction });
    const [role] = await Role.findOrCreate({ where: { role_value: 'SUPER_ADMIN' }, defaults: { role_name: '平台管理员', type: 2 }, transaction });
    await UserRole.create({ user_id: user.id, role_id: role.id }, { transaction });
    credentials.id = user.id;
    fs.writeFileSync(credentialsPath, JSON.stringify(credentials, null, 2), { mode: 0o600, flag: 'wx' });
  });
  console.log('Initial admin created; private credentials saved on the server.');
})().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => db.close());
