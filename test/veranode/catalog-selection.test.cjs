const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const read = file => fs.readFileSync(path.resolve(__dirname, '../..', file));
const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

for (const channel of ['stable', 'beta']) {
  test(channel + ' initialization, descriptor and runtime select identical release bytes', () => {
    const suffix = channel === 'stable' ? '' : '-beta';
    const selection = JSON.parse(read('releases/veranode-initialization' + suffix + '.json'));
    const runtime = JSON.parse(read('releases/veranode-runtime' + suffix + '.json'));
    const dir = 'dist/veranode-zero/' + selection.revision + '/';
    assert.equal(selection.channel, channel);
    assert.equal(selection.path, dir + 'initialize.json');
    assert.equal(selection.releaseUrl, 'https://github.com/deradrea/Daily-BangleApps/releases/tag/' + selection.revision);
    const bytes = read(selection.path);
    const bundle = JSON.parse(bytes);
    const descriptor = JSON.parse(read(dir + 'descriptor.json'));
    assert.equal(selection.sha256, sha256(bytes));
    assert.equal(selection.size, bytes.length);
    assert.equal(descriptor.revision, selection.revision);
    assert.equal(descriptor.sha256, selection.sha256);
    assert.equal(descriptor.size, bytes.length);
    assert.equal(bundle.sourceCommit, selection.sourceCommit);
    assert.equal(bundle.sourceManifestSha256, sha256(read(dir + 'source-manifest.json')));
    assert.equal(selection.runtimeRevision, runtime.revision);
    assert.equal(bundle.runtimeRevision, runtime.revision);
    assert.equal(bundle.runtimePackageSha256, runtime.sha256);
    assert.equal(selection.runtimePackageSha256, runtime.sha256);
    assert.equal(sha256(read(runtime.path)), runtime.sha256);
  });
}
