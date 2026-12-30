import { Component, type ReactNode } from 'react'
import { Splash } from '../App'

/** If a screen ever breaks, say so and offer a way back instead of a blank page. */
export class Safety extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError() { return { broken: true } }
  render() {
    return this.state.broken ? <Splash text="Something went wrong on this screen. Your stamps are saved." retry /> : this.props.children
  }
}
