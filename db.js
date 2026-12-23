const mongoose = require("mongoose");
const { atlasFallback } = require('./utils/atlas');
const dotenv = require("dotenv");
const { AsyncLocalStorage } = require('async_hooks');

dotenv.config();

const asyncLocalStorage = new AsyncLocalStorage();

// Share a cold start across requests, but allow a retry after a failed connection.
let connecting;
const connectDB = async () => {
  if (mongoose.connection.readyState === 1) return mongoose;
  if (!connecting) {
    const uri = process.env.AURORA_MONGODB_URI?.trim() || process.env.MONGODB_URI?.trim() ||
      (process.env.NODE_ENV !== "production" && "mongodb://localhost:27017/aurora_bank");
    if (!uri) throw new Error("MONGODB_URI is required");
    const connect = target => mongoose.connect(target, { serverSelectionTimeoutMS: 5000 });
    connecting = connect(uri)
      .catch(error => {
        if (!['ENOTFOUND', 'ENODATA'].includes(error.code)) throw error;
        const fallback = atlasFallback(uri, process.env.MONGODB_ATLAS_SEEDS);
        if (!fallback) {
          // Log only a validated Atlas DNS name, never the URI or error message.
          const host = String(error.hostname || '').replace(/^_mongodb\._tcp\./, '');
          const atlasHost = /^[a-z0-9-]+\.[a-z0-9]+\.mongodb\.net$/i.test(host);
          console.warn('Database DNS lookup failed', atlasHost ? host : 'unknown host',
            process.env.MONGODB_ATLAS_SEEDS ? 'no matching seed domain' : 'no seed list');
          throw error;
        }
        console.warn('Atlas DNS discovery failed, using configured replica set');
        return connect(fallback);
      })
      .finally(() => { connecting = undefined; });
  }
  return connecting;
};

const guestSchema = require('./utils/guestSchema');

function getModel(name, schema) {
  const guest = !!asyncLocalStorage.getStore()?.guestId;
  const conn = guest
    ? mongoose.connection.useDb('aurora_bank_guests', { useCache: true })
    : mongoose.connection;
  return conn.models[name] || conn.model(name, guest ? guestSchema(schema, asyncLocalStorage) : schema);
}

module.exports = { mongoose, connectDB, getModel, asyncLocalStorage };
