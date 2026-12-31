export interface TChangePassword {
  oldPassword: string;
  newPassword: string;
}

export interface TResetPassword {
  token: string;
  newPassword: string;
}
