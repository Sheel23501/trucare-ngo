// Calls to the NGO server. Errors carry the server's plain message and code (step 7.1).
export class ApiError extends Error {
  constructor(message, code, status) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export const postJson = async (path, body, { token } = {}) => {
  let res;
  try {
    res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Can’t reach TruCare right now. Check your internet and try again.', 'NETWORK', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || 'Something went wrong. Please try again.', data.code || 'SERVER_ERROR', res.status);
  return data;
};

export const checkInviteCode = (code, role = 'kid') => postJson('/api/invites/check', { code, role });

// Kid accounts (step 7.2): both return { username, token } (a Firebase custom token).
export const joinAsKid = ({ code, dob, pin }) => postJson('/api/kids/join', { code, dob, pin });
export const signInAsKid = ({ username, pin }) => postJson('/api/kids/sign-in', { username, pin });
