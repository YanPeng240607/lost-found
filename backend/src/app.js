const path = require('node:path');
const fs = require('node:fs');
const express = require('express');
const config = require('./config/app.config');
const { traceMiddleware } = require('./middlewares/trace');
const { optionalAuth } = require('./middlewares/auth');
const { notFoundHandler, errorHandler } = require('./middlewares/error-handler');
const items = require('./services/items.service');
const routes = require('./routes');

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('query parser', 'simple');
  app.use(traceMiddleware);
  app.use((req, res, next) => {
    // 默认同源部署。开发期也可由本机的 Vite 页面直接请求。
    const origin = req.headers.origin;
    if (origin && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
      res.set('Access-Control-Allow-Origin', origin);
      res.vary('Origin');
      res.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
      res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, Idempotency-Key');
      res.set('Access-Control-Expose-Headers', 'X-Trace-Id');
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });

  app.use(config.apiPrefix, optionalAuth, express.json({ limit: '1mb' }), routes);
  app.use('/api', notFoundHandler);

  // 图片也走归属和审核校验，不把上传目录直接挂成公共静态目录。
  app.get('/uploads/items/:name', optionalAuth, (req, res) => {
    const image = items.readImage(req.user, '/uploads/items/' + req.params.name);
    res.type('image/jpeg').send(image);
  });
  app.use('/uploads', notFoundHandler);

  const index = path.join(config.frontendDir, 'index.html');
  const demo = path.join(config.publicDir, 'demo.html');
  app.get('/static/demo.html', (req, res) => res.sendFile(demo));
  if (fs.existsSync(index)) {
    app.use(express.static(config.frontendDir, { index: false }));
    app.get('*', (req, res, next) => {
      if (!req.accepts('html') || path.extname(req.path)) return next();
      res.sendFile(index);
    });
  } else {
    app.get('/', (req, res) => res.sendFile(demo));
  }
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
