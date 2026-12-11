module.exports = {
  ...process,
  env: {
    ...process.env,
    API_BASE_URL: 'http://localhost:8000',
  },
};
