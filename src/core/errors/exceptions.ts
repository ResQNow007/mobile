
declare global {
  interface ErrorConstructor {
    captureStackTrace(targetObject: object, constructorOpt?: Function): void;
  }
}

export class NetworkError extends Error {
  code: number | null;

  constructor(
    message: string = "Vérifiez votre connexion Internet",
    code: number | null = null
  ) {
    super(message);

    this.name = "NetworkError";
    this.code = code;

    Object.setPrototypeOf(this, new.target.prototype);

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, NetworkError);
    }
  }
}

export class TimeoutError extends Error {
  code: number | null;

  constructor(
    message: string = "Temps écoulé : le serveur ne répond pas",
    code: number | null = null
  ) {
    super(message);

    this.name = "TimeoutError";
    this.code = code;

    Object.setPrototypeOf(this, new.target.prototype);
    
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, TimeoutError);
    }
  }
}

export class ServerUnreachableError extends Error {
  code: number | null;

  constructor(
    message: string = "Le serveur n'est pas accessible",
    code: number | null = null
  ) {
    super(message);

    this.name = "ServerUnreachableError";
    this.code = code;

    Object.setPrototypeOf(this, new.target.prototype);

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, ServerUnreachableError);
    }
  }
}

export class ServerInternalError extends Error {
  code: number | null;

  constructor(
    message: string = "Le serveur a rencontré une erreur interne",
    code: number | null = null
  ) {
    super(message);

    this.name = "ServerInternalError";
    this.code = code;

    Object.setPrototypeOf(this, new.target.prototype);

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, ServerInternalError);
    }
  }
}

export class AuthenticationError extends Error {
  code: number;

  constructor(
    message: string = "Authentification requise, veuillez vous connecter",
    code: number = 401
  ) {
    super(message);

    this.name = "AuthenticationError";
    this.code = code;

    Object.setPrototypeOf(this, new.target.prototype);

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, AuthenticationError);
    }
  }
}

export class ValidationError extends Error {
  code: number;
  details: unknown;

  constructor(
    message: string = "Données invalides",
    code: number = 400,
    details: unknown = null
  ) {
    super(message);

    this.name = "ValidationError";
    this.code = code;
    this.details = details;

    Object.setPrototypeOf(this, new.target.prototype);

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, ValidationError);
    }
  }
}
