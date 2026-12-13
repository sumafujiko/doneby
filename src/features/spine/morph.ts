// Update a row in place from freshly rendered HTML, keeping every element whose tag still matches.
// Before this, a row whose HTML changed at all (for example only its start time, after another card was
// moved) was replaced by a new element: its running animations, hover and focus were lost and the card
// visibly "refreshed". Now only the attributes and text that changed are touched.

/** Make `a` look like `b`: same attributes, same children. `b` is consumed (its nodes may move into `a`). */
export function morph(a: Element, b: Element) {
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name)
  for (const { name, value } of [...b.attributes])
    if (a.getAttribute(name) !== value) a.setAttribute(name, value)
  const ac = [...a.childNodes],
    bc = [...b.childNodes]
  bc.forEach((y, i) => {
    const x = ac[i]
    if (!x) a.appendChild(y)
    else if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName) a.replaceChild(y, x)
    else if (x.nodeType === Node.ELEMENT_NODE) morph(x as Element, y as Element)
    else if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue
  })
  for (let i = bc.length; i < ac.length; i++) ac[i].remove()
}
