export default class Validators {
  /* =========================================================
     EMAIL
  ========================================================= */

  private static readonly EMAIL_REGEX =
    /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[A-Za-z]{2,}$/;

  static isValidEmail(email: string): boolean {
    return this.EMAIL_REGEX.test(email.trim());
  }

  /* =========================================================
     PASSWORD
     - Min 8 chars
     - 1 uppercase
     - 1 lowercase
     - 1 number
  ========================================================= */

  private static readonly STRONG_PASSWORD_REGEX =
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;

  static isStrongPassword(password: string): boolean {
    return this.STRONG_PASSWORD_REGEX.test(password);
  }

  /* =========================================================
     PHONE
     - Basic international validation
  ========================================================= */

  private static readonly PHONE_REGEX =
    /^\+?[1-9]\d{7,14}$/;

  static isValidPhone(phone: string): boolean {
    return this.PHONE_REGEX.test(
      phone.replace(/\s/g, "")
    );
  }

  /* =========================================================
     URL
  ========================================================= */

  private static readonly URL_REGEX =
    /^(https?:\/\/)?([\w.-]+)\.([a-z]{2,})(\/.*)?$/i;

  static isValidUrl(url: string): boolean {
    return this.URL_REGEX.test(url.trim());
  }

  /* =========================================================
     USERNAME
     - 3 to 20 chars
     - letters, numbers, _
  ========================================================= */

  private static readonly USERNAME_REGEX =
    /^[a-zA-Z0-9_]{3,20}$/;

  static isValidUsername(username: string): boolean {
    return this.USERNAME_REGEX.test(username.trim());
  }

  /* =========================================================
     OTP CODE
     - 4 to 8 digits
  ========================================================= */

  private static readonly OTP_REGEX =
    /^\d{4,8}$/;

  static isValidOtp(code: string): boolean {
    return this.OTP_REGEX.test(code.trim());
  }

  /* =========================================================
     EMPTY STRING
  ========================================================= */

  static isNotEmpty(value: string): boolean {
    return value.trim().length > 0;
  }

  /* =========================================================
     MIN LENGTH
  ========================================================= */

  static hasMinLength(
    value: string,
    min: number
  ): boolean {
    return value.trim().length >= min;
  }

  /* =========================================================
     MAX LENGTH
  ========================================================= */

  static hasMaxLength(
    value: string,
    max: number
  ): boolean {
    return value.trim().length <= max;
  }

  /* =========================================================
     ONLY NUMBERS
  ========================================================= */

  private static readonly NUMBERS_REGEX =
    /^\d+$/;

  static isOnlyNumbers(value: string): boolean {
    return this.NUMBERS_REGEX.test(value);
  }

  /* =========================================================
     ONLY LETTERS
  ========================================================= */

  private static readonly LETTERS_REGEX =
    /^[A-Za-z]+$/;

  static isOnlyLetters(value: string): boolean {
    return this.LETTERS_REGEX.test(value);
  }
}