module.exports = (err, req, res, next) => {
  if (res.headersSent) return next(err);
  // Problems with the request itself: bad JSON, wrong file type, file too large
  const status = err.status || (err.name === "MulterError" ? 400 : 500);
  if (status >= 500) console.error(err.stack);
  const hide = status >= 500 && process.env.NODE_ENV === "production";
  res
    .status(status)
    .json({ success: false, message: hide ? "Server error" : err.message });
};
