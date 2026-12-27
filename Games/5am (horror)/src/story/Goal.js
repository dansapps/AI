// Goal.js
// @version 0.11.0
// The objective in the corner of the screen. A new one comes up brightly and then
// steps back, so it can be read at any time and is never in the way.

export class Goal {
  constructor(bus) {
    this.root = document.getElementById('goal');
    this.words = this.root.querySelector('p');
    bus.on('story:objective', ({ text }) => {
      // Only a number has changed: no need to call out.
      const same = this.root.classList.contains('shown') && text.replace(/\d+/g, '') === this.words.textContent.replace(/\d+/g, '');
      if (text) this.words.textContent = text;
      this.root.classList.toggle('shown', !!text);
      if (text && same) return;
      this.root.classList.remove('fresh');
      if (!text) return;
      void this.root.offsetWidth; // starts the animation over
      this.root.classList.add('fresh');
    });
  }
}
