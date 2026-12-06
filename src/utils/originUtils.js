const normalizeOrigin = (value) => {
  if (typeof value !== "string" || !value.trim()) return null;

  try {
    return new URL(value.trim()).origin;
  } catch {
    return null;
  }
};

const getAllowedOrigins = () => {
  const configured = [
    process.env.CLIENT_URL,
    ...(process.env.CLIENT_URLS || "").split(/[\s,;]+/),
  ];

  return [...new Set(configured.map(normalizeOrigin).filter(Boolean))];
};

const isAllowedOrigin = (origin) => {
  const normalized = normalizeOrigin(origin);
  return Boolean(normalized && getAllowedOrigins().includes(normalized));
};

module.exports = {
  normalizeOrigin,
  getAllowedOrigins,
  isAllowedOrigin,
};
