import { Component, Fragment, type ErrorInfo, type ReactNode } from "react";

export const MAP_UNAVAILABLE =
  "Kartet kan ikke vises i denne nettleseren. Tallene og grafene virker som vanlig.";

export function CalmNotice({
  message,
  onRetry,
  role = "alert",
}: {
  message: string;
  onRetry?: () => void;
  role?: "alert" | "status";
}) {
  return (
    <div role={role} className="rounded-2xl border border-line bg-white px-4 py-10 text-center">
      <p className="mx-auto max-w-md text-sm leading-relaxed text-ink">{message}</p>
      {onRetry && (
        <button
          type="button"
          className="mt-4 rounded-full bg-fjord px-4 py-1.5 text-sm font-medium text-white hover:bg-fjord/90"
          onClick={onRetry}
        >
          Prøv igjen
        </button>
      )}
    </div>
  );
}

interface ErrorBoundaryProps {
  children: ReactNode;
  message: string;
  className?: string;
}

interface ErrorBoundaryState {
  error: Error | null;
  nonce: number;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null, nonce: 0 };

  static getDerivedStateFromError(error: Error): Pick<ErrorBoundaryState, "error"> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  reset = () => {
    this.setState((current) => ({ error: null, nonce: current.nonce + 1 }));
  };

  render() {
    if (this.state.error) {
      const notice = <CalmNotice message={this.props.message} onRetry={this.reset} />;
      if (!this.props.className) return notice;
      return <div className={this.props.className}>{notice}</div>;
    }
    return <Fragment key={this.state.nonce}>{this.props.children}</Fragment>;
  }
}

export function MapBoundary({ children }: { children: ReactNode }) {
  return <ErrorBoundary message={MAP_UNAVAILABLE}>{children}</ErrorBoundary>;
}
