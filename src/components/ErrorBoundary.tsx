import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("The application encountered an unexpected error.", error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="fatal-error" role="alert">
          <div className="fatal-error-mark">!</div>
          <h1>That wasn’t supposed to happen.</h1>
          <p>Something went wrong while loading the player. Your saved music stays on this device.</p>
          <button onClick={() => window.location.reload()}>Reload afterhours</button>
        </main>
      );
    }

    return this.props.children;
  }
}
