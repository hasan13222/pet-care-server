export const USER_ROLE = {
  admin: 'admin',
  user: 'user',
} as const;

// What other people may see. Never add email or role here.
export const PUBLIC_USER_FIELDS = 'name profile_picture createdAt';
export const PUBLIC_PROFILE_FIELDS = `${PUBLIC_USER_FIELDS} phone address following`;
