import { Component, type ErrorInfo, type ReactNode } from 'react'

type Props = { children: ReactNode }
type State = { failed: boolean }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(error, info.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="home-screen legal-page">
        <h1>Something went wrong</h1>
        <p>The board could not stay open. Reload the page to keep playing.</p>
        <button type="button" className="primary-button" onClick={() => window.location.assign('/')}>
          Back to Knightline
        </button>
      </main>
    )
  }
}
