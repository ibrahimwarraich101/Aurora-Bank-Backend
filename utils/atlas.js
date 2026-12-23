// Use the Atlas standard connection string only when SRV discovery fails.
// Keep credentials, database name and application options in MONGODB_URI.
function atlasFallback(uri, seeds) {
  if (!seeds || !uri.startsWith('mongodb+srv://')) return null;
  const original = new URL(uri);
  const match = /^mongodb:\/\/([^/?#@]+)\/\?(.+)$/.exec(seeds);
  if (!match || !original.hostname.endsWith('.mongodb.net')) return null;
  const suffix = original.hostname.slice(original.hostname.indexOf('.'));
  if (!match[1].split(',').every(host =>
    /^[a-z0-9-]+\.[a-z0-9]+\.mongodb\.net:27017$/.test(host) &&
    host.endsWith(suffix + ':27017'))) return null;
  const params = new URLSearchParams(match[2]);
  if (params.get('ssl') !== 'true' || !params.has('replicaSet')) return null;
  for (const [key, value] of original.searchParams) {
    if (!['tls', 'ssl', 'replicaset', 'srvservicename', 'srvmaxhosts'].includes(key.toLowerCase())) {
      params.set(key, value);
    }
  }
  const credentials = original.username ? original.username + ':' + original.password + '@' : '';
  return 'mongodb://' + credentials + match[1] + (original.pathname || '/') + '?' + params;
}

module.exports = { atlasFallback };
