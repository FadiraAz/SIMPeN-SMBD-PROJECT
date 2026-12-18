import { ValidationError } from '../utils/appError';

/**
 * Data bisnis tidak valid (dilempar oleh constructor / method class domain).
 * Turunan ValidationError, jadi errorHandler mengubahnya menjadi 422.
 */
export class DomainError extends ValidationError {
  constructor(field: string, message: string, code = 'ERR-VAL-02') {
    super(code, message, [{ field, message }]);
    this.name = 'DomainError';
  }
}
