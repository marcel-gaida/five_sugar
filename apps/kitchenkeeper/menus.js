/**
 * KitchenKeeper: the menus in the bar of an open recipe.
 * The entries are normal buttons, and each one is connected where its feature is.
 */
function closeMenus() {
    for (const button of document.querySelectorAll('.menu-button')) {
        const list = button.nextElementSibling;
        // The keyboard goes on from the menu, unless the chosen entry has put it somewhere else.
        if (list.contains(document.activeElement)) button.focus();
        button.setAttribute('aria-expanded', 'false');
        list.classList.add('hidden');
    }
}

function openMenu(button) {
    closeMenus();
    button.setAttribute('aria-expanded', 'true');
    const list = button.nextElementSibling;
    list.classList.remove('hidden', 'to-left');
    if (list.getBoundingClientRect().right > innerWidth - 8) list.classList.add('to-left');
}

const openedMenu = () => document.querySelector('.menu-button[aria-expanded="true"]');

function menuKeys(e) {
    const menu = e.target.closest('.menu');
    const down = e.key === 'ArrowDown' || e.key === 'ArrowUp';
    if (!menu || !(down || ((e.key === 'Escape' || e.key === 'Tab') && openedMenu()))) return;
    if (e.key === 'Tab') { closeMenus(); return; }
    e.preventDefault();
    e.stopPropagation(); // the recipe stays open and on its page
    if (e.key === 'Escape') { closeMenus(); return; }
    const button = menu.querySelector('.menu-button');
    if (openedMenu() !== button) openMenu(button);
    const items = [...menu.querySelectorAll('.menu-item:not(.hidden)')];
    const at = items.indexOf(document.activeElement), step = e.key === 'ArrowDown' ? 1 : -1;
    items[at < 0 ? (step > 0 ? 0 : items.length - 1) : (at + step + items.length) % items.length].focus();
}

document.addEventListener('DOMContentLoaded', () => {
    for (const button of document.querySelectorAll('.menu-button')) {
        button.addEventListener('click', () => (openedMenu() === button ? closeMenus() : openMenu(button)));
        button.nextElementSibling.addEventListener('click', (e) => { if (e.target.closest('.menu-item')) closeMenus(); });
    }
    document.addEventListener('keydown', menuKeys, true);
    document.addEventListener('pointerdown', (e) => { if (openedMenu() && !e.target.closest('.menu')) closeMenus(); }, true);
    window.addEventListener('blur', closeMenus); // a click into a saved page
});
