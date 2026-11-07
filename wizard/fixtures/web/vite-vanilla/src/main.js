import './style.css'
import { setupCounter } from './counter.js'

document.querySelector('#app').innerHTML = `
  <h1>Hello Vite!</h1>
  <button id="counter" type="button"></button>
`

setupCounter(document.querySelector('#counter'))
