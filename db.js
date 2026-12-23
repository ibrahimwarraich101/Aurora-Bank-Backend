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
    const uri = process.env.MONGODB_URI?.trim() ||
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

/**
 * Multi-tenant helper: Returns the connection for the current context
 */
const getActiveConnection = () => {
  const store = asyncLocalStorage.getStore();
  if (store && store.guestDbName) {
    // .useDb() returns a connection to the specific DB, reusing the same base connection pool
    return mongoose.connection.useDb(store.guestDbName, { useCache: true });
  }
  return mongoose.connection;
};

/**
 * Helper to get a model bound to the active connection.
 * It ensures that the model is registered on the specific connection (guest or main).
 */
const getModel = (modelName, schema) => {
  const conn = getActiveConnection();
  // Check if model is already registered on this connection to avoid errors
  return conn.models[modelName] || conn.model(modelName, schema);
};

module.exports = {
  mongoose,
  connectDB,
  getActiveConnection,
  getModel,
  asyncLocalStorage
};