// mysql2 validates the certificate chain and the database DNS name.
// Private hosting CAs can be supplied to Node through NODE_EXTRA_CA_CERTS.
export const databaseTls = { rejectUnauthorized: true, verifyIdentity: true };
