const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });

const express = require('express');
const cors = require('cors');
require('./database/db');

const app = express();

app.use(cors());
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', require('./routes/auth'));
app.use('/api/common', require('./routes/common'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/student', require('./routes/student'));
app.use('/api/lecturer', require('./routes/lecturer'));
app.use('/api/academic', require('./routes/academic'));
app.use('/api/finance', require('./routes/finance'));

app.use((req, res) => {
  res.status(404).json({ message: 'Không tìm thấy đường dẫn API' });
});

app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Dữ liệu JSON không hợp lệ' });
  }
  if (res.headersSent) {
    return next(err);
  }
  console.error('Unhandled server error:', err && err.message ? err.message : 'Unknown error');
  return res.status(500).json({ message: 'Lỗi hệ thống nội bộ' });
});

function startServer(port = Number(process.env.PORT) || 5000) {
  return app.listen(port, () => {
    console.log(`UniPortal backend server is running on port ${port}`);
  });
}

if (require.main === module) {
  startServer();
}

module.exports = { app, startServer };
