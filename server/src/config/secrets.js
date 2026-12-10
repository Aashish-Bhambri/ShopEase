// JWT secrets must come from the environment. There is deliberately no fallback value:
// a guessable default would let anyone mint admin tokens.

const read = (name, label = name) => {
    const value = process.env[name]?.trim();
    if (!value) {
        throw new Error(`${label} is not set. Add it to server/.env (or the deployment environment).`);
    }
    return value;
};

export const getAccessSecret = () => process.env.ACCESS_TOKEN_SECRET?.trim() || read("JWT_SECRET", "ACCESS_TOKEN_SECRET (or JWT_SECRET)");
export const getRefreshSecret = () => read("REFRESH_TOKEN_SECRET");

export const assertSecretsConfigured = () => {
    getAccessSecret();
    getRefreshSecret();
};
