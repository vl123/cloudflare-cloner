export class ErrorHandler {
  static formatCloudflareError(error) {
    // Try to extract detailed error message from Cloudflare API response
    if (error.response?.data?.errors?.length > 0) {
      const cfError = error.response.data.errors[0];
      return {
        message: cfError.message,
        code: cfError.code,
        statusCode: error.response.status,
        fullMessage: `${cfError.message} (Code: ${cfError.code})`
      };
    }
    
    // Fallback to basic error information
    return {
      message: error.message,
      code: null,
      statusCode: error.response?.status,
      fullMessage: error.message
    };
  }

  static logCloudflareError(logger, error, context = '') {
    const errorInfo = this.formatCloudflareError(error);
    const prefix = context ? `${context}: ` : '';
    
    logger.error(`${prefix}${errorInfo.fullMessage}`);
    
    if (errorInfo.statusCode) {
      logger.error(`HTTP Status: ${errorInfo.statusCode}`);
    }
  }

  static isPermissionError(error) {
    return error.response?.status === 403;
  }

  static isPlanLimitationError(error) {
    const errorCode = error.response?.data?.errors?.[0]?.code;
    // Common Cloudflare error codes for plan limitations
    return errorCode === 1004 || errorCode === 1005 || errorCode === 1006;
  }

  static isRateLimitError(error) {
    return error.response?.status === 429;
  }
}