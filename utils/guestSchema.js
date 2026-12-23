// Guest models live in a separate database. Scope each operation to the
// verified session, including joins and uniqueness checks, and expire its data.
module.exports = function guestSchema(original, context) {
  const schema = original.clone();
  const indexes = schema.indexes();
  schema.clearIndexes();
  schema.eachPath((_, path) => path.index(false));
  for (const [fields, options] of indexes) {
    schema.index({ guestId: 1, ...fields }, options);
  }
  function session() {
    const active = context.getStore();
    if (!active?.guestId || !active.expiresAt) throw Error('Missing guest session');
    return active;
  }
  schema.add({
    guestId: { type: String, immutable: true, required: true, select: false, default: () => session().guestId },
    expiresAt: { type: Date, immutable: true, required: true, select: false, default: () => session().expiresAt }
  });
  schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  schema.pre(/^(find|countDocuments|update|delete|replace)/, function () {
    this.where({ guestId: session().guestId });
  });
  schema.pre('aggregate', function () {
    const guestId = session().guestId;
    const pipeline = this.pipeline();
    pipeline.unshift({ $match: { guestId } });
    for (const stage of pipeline) {
      if (stage.$lookup) {
        stage.$lookup.pipeline = [{ $match: { guestId } }, ...(stage.$lookup.pipeline || [])];
      }
    }
  });
  return schema;
};
