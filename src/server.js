const { PORT } = require('./config');
const { cleanupExpiredShares } = require('./shared/cleanup');

const app = require('./app');

setInterval(() => {
  cleanupExpiredShares().catch((err) => console.error('Cleanup failed:', err));
}, 60 * 1000).unref();

app.listen(PORT, () => {
  console.log(`DropCode is running at http://localhost:${PORT}`);
});
