import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;

  label?: string;

  compact?: boolean;
}

interface State {
  failed: boolean;
}


export class ErrorBoundary extends Component<Props, State> {
  override state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error(`[asset-manager] ${this.props.label ?? "view"} crashed`, error, info.componentStack);
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    const text = this.props.compact
      ? "Couldn't display Asset Manager. Tap to open the app."
      : "Something went wrong while showing this screen.";
    return (
      <div
        role="alert"
        className={this.props.compact ? "card widget-panel widget-center" : "card"}
        style={this.props.compact ? undefined : { margin: "24px 16px", padding: 16, textAlign: "center" }}
      >
        <div>{text}</div>
        {!this.props.compact && (
          <button type="button" style={{ marginTop: 12 }} onClick={() => window.location.reload()}>
            Reload
          </button>
        )}
      </div>
    );
  }
}
