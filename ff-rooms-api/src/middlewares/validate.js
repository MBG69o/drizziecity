const { badRequest } = require('../errors');

const validate = (schema, source = 'body') => (req, res, next) => {
  const parsed = schema.safeParse(req[source] ?? {});
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => ({ field: i.path.join('.') || null, message: i.message }));
    return next(badRequest('Dados inválidos', details));
  }
  req[source === 'body' ? 'body' : 'validQuery'] = parsed.data;
  return next();
};

module.exports = { validate };
