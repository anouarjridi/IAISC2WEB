'use strict';

class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

class ConflictError extends Error {
  constructor() { super('Conditional database write conflicted.'); }
}

module.exports = {ApiError, ConflictError};
