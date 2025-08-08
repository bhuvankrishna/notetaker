import React from 'react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
    this.setState({
      error: error,
      errorInfo: errorInfo
    });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="error-boundary">
          <div className="error-content">
            <h2>Something went wrong</h2>
            <details>
              <summary>Error details (click to expand)</summary>
              <pre className="error-details">
                {this.state.error && this.state.error.toString()}
                <br />
                {this.state.errorInfo && this.state.errorInfo.componentStack}
              </pre>
            </details>
            <button 
              onClick={() => {
                this.setState({ hasError: false, error: null, errorInfo: null });
              }}
              className="error-retry-button"
            >
              Try Again
            </button>
            <button 
              onClick={() => window.location.reload()}
              className="error-reload-button"
            >
              Reload Page
            </button>
          </div>
          
          <style jsx>{`
            .error-boundary {
              display: flex;
              align-items: center;
              justify-content: center;
              min-height: 100vh;
              padding: 20px;
              background-color: #fef2f2;
            }
            
            .error-content {
              max-width: 600px;
              padding: 24px;
              background: white;
              border-radius: 8px;
              border: 1px solid #fecaca;
              box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
            }
            
            .error-content h2 {
              color: #dc2626;
              margin-bottom: 16px;
            }
            
            .error-details {
              background: #f9fafb;
              padding: 16px;
              border-radius: 4px;
              font-size: 14px;
              overflow: auto;
              max-height: 300px;
              border: 1px solid #e5e7eb;
            }
            
            .error-retry-button,
            .error-reload-button {
              margin-top: 16px;
              margin-right: 8px;
              padding: 8px 16px;
              border: none;
              border-radius: 4px;
              cursor: pointer;
              font-weight: 500;
            }
            
            .error-retry-button {
              background-color: #3b82f6;
              color: white;
            }
            
            .error-retry-button:hover {
              background-color: #2563eb;
            }
            
            .error-reload-button {
              background-color: #6b7280;
              color: white;
            }
            
            .error-reload-button:hover {
              background-color: #4b5563;
            }
          `}</style>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;