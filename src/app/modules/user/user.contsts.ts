export const USER_ROLE = {
  admin: 'admin',
  user: 'user',
} as const;

export const MIN_PASSWORD_LENGTH = 8;

// What other people may see. Never add email, role, phone or address here.
export const PUBLIC_USER_FIELDS = 'name profile_picture createdAt';
export const PUBLIC_PROFILE_FIELDS = `${PUBLIC_USER_FIELDS} following`;
// Removes what only the owner may see, for answers to admins.
export const WITHOUT_CONTACT_FIELDS = '-phone -address';
