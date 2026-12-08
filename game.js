const dialog = document.getElementById('infoDialog');
const dialogTitle = document.getElementById('dialogTitle');
const dialogEyebrow = document.getElementById('dialogEyebrow');
const dialogBody = document.getElementById('dialogBody');
 
function showDialog(eyebrow, title, body) {
  dialogEyebrow.textContent = eyebrow;
  dialogTitle.textContent = title;
  dialogBody.innerHTML = body;
  dialog.showModal();
}
 
document.getElementById('playButton').addEventListener('click', () => {
  showDialog(
    'CHOOSE YOUR ROUTE',
    'Three levels await!',
    `<p>Our level selection screen is the next part we'll build.</p>
     <ul>
       <li><strong>Tiny Town</strong> — Easy</li>
       <li><strong>Snowy Streets</strong> — Medium</li>
       <li><strong>Santa's Final Delivery</strong> — Hard</li>
     </ul>
     <p>Next up: we'll turn these into playable level buttons.</p>`
  );
});
 
document.getElementById('howToPlayButton').addEventListener('click', () => {
  showDialog(
    'SANTA'S GUIDE',
    'How to Play',
    `<ul>
       <li><strong>Arrow keys / WASD:</strong> Move the sleigh.</li>
       <li><strong>Space:</strong> Collect a gift or deliver it at a house.</li>
       <li><strong>Shift:</strong> Activate Rudolph's 5-second Dash.</li>
       <li><strong>M:</strong> Open or close the map.</li>
       <li><strong>Esc:</strong> Pause the game.</li>
     </ul>
     <p>Carry one gift at a time and deliver it to the house showing the matching symbol.</p>`
  );
});
 
document.getElementById('helpButton').addEventListener('click', () => {
  showDialog(
    'NEED A HAND?',
    'Quick Help',
    `<p>Pick up a gift at a glowing Gift Station, then check the map for the matching house.</p>
     <p>If you're already carrying a gift, you must deliver it before collecting another one.</p>
     <p>A wrong-house delivery costs <strong>25 points</strong>.</p>`
  );
});
 
document.getElementById('settingsButton').addEventListener('click', () => {
  showDialog(
    'GAME SETTINGS',
    'Settings',
    `<p>Settings will include music, sound and falling-snow controls.</p>
     <p>For now, the start screen uses a visual snow effect. The Christmas instrumental will be added with the game audio stage.</p>`
  );
});
 
document.getElementById('closeDialog').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (event) => {
  if (event.target === dialog) dialog.close();
});
