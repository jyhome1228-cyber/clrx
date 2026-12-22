/* Switch between the two approved product visuals without a network dependency. */
document.querySelectorAll('[data-product-gallery]').forEach((gallery) => {
  const frames = Array.from(gallery.querySelectorAll('[data-gallery-frame]'));
  const buttons = Array.from(gallery.querySelectorAll('[data-gallery-thumb]'));
  buttons.forEach((button, index) => {
    button.addEventListener('click', () => {
      frames.forEach((frame, i) => { frame.hidden = i !== index; });
      buttons.forEach((thumb, i) => thumb.setAttribute('aria-pressed', String(i === index)));
    });
  });
});
