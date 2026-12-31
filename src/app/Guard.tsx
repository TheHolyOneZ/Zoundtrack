import { Component, type ReactNode } from "react";
import { Button } from "@/components/ui";
import { go } from "@/lib/nav";
import { resetLook } from "@/lib/reset";
import { Empty } from "@/screens/parts";

export class Guard extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError = () => ({ broken: true });
  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <main className="page">
        <div className="page-in">
          <Empty title="This page broke">
            <p>That is a mistake in Zoundtrack, not yours. Your music goes on.</p>
            <div className="flex gap-2">
              <Button kind="main" onClick={() => this.setState({ broken: false })}>
                Try again
              </Button>
              <Button onClick={() => go({ at: "home" })}>Go home</Button>
            </div>
          </Empty>
        </div>
      </main>
    );
  }
}

export class FrameGuard extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError = () => ({ broken: true });
  componentDidCatch() {
    resetLook();
  }
  componentDidUpdate(before: { children: ReactNode }) {
    if (this.state.broken && before.children !== this.props.children)
      this.setState({ broken: false });
  }
  render() {
    return this.state.broken ? null : this.props.children;
  }
}
