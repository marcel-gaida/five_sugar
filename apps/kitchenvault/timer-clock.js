// The clock of the cooking timer. See startTimer in popup.js.
let ticking = null;
onmessage = ({ data }) => {
    clearInterval(ticking);
    if (data === 'start') ticking = setInterval(() => postMessage('tick'), 250);
};
