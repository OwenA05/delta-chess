import { Component } from 'react'

// Keeps one broken page from taking the others with it. A page can fail to load if the
// website was updated or stopped while it was open.
export default class PageError extends Component {
  state = { failed: false }
  static getDerivedStateFromError = () => ({ failed: true })

  render() {
    if (!this.state.failed) return this.props.children
    return this.props.active && <p className="error banner" role="alert">This page couldn't open. Reload to try again.</p>
  }
}
