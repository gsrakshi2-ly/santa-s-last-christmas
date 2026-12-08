const screens = {

  home: document.getElementById('homeScreen'),

  levels: document.getElementById('levelScreen'),

  intro: document.getElementById('levelIntroScreen')

};

 

const levelDetails = {

  1: {

    title: 'Tiny Town',

    difficulty: 'EASY',

    description: 'Learn the controls, explore a small maze and deliver every gift in Tiny Town.'

  },

  2: {

    title: 'Snowy Streets',

    difficulty: 'MEDIUM',

    description: 'Navigate a larger maze, find more houses and steer carefully across slippery ice patches.'

  },

  3: {

    title: "Santa's Final Delivery",

    difficulty: 'HARD',

    description: 'Take on the biggest maze, moving snowmen and Santa’s most challenging delivery route.'

  }

};

 

let selectedLevel = 1;

 

function showScreen(screenName) {

  Object.values(screens).forEach(screen => screen.classList.remove('active'));

  screens[screenName].classList.add('active');

  window.scrollTo({ top: 0, behavior: 'smooth' });

}

 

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

 

document.getElementById('playButton').addEventListener('click', () => showScreen('levels'));

document.getElementById('backHomeButton').addEventListener('click', () => showScreen('home'));

document.getElementById('backLevelsButton').addEventListener('click', () => showScreen('levels'));

 

document.querySelectorAll('.level-stop').forEach(button => {

  button.addEventListener('click', () => {

    selectedLevel = Number(button.dataset.level);

    const level = levelDetails[selectedLevel];

    document.getElementById('introTitle').textContent = level.title;

    document.getElementById('introDifficulty').textContent = level.difficulty;

    document.getElementById('introDescription').textContent = level.description;

    showScreen('intro');

  });

});

 

document.getElementById('startLevelButton').addEventListener('click', () => {

  const level = levelDetails[selectedLevel];

  showDialog(

    'COMING IN THE NEXT BUILD',

    `${level.title} is selected!`,

    `<p>The level selection and briefing screens are working.</p>

     <p>The playable maze, sleigh movement, gifts and timer are the next coding milestone.</p>`

  );

});

 

document.getElementById('howToPlayButton').addEventListener('click', () => {

  showDialog('SANTA’S GUIDE', 'How to Play',

    `<ul>

      <li><strong>Arrow keys / WASD:</strong> Move the sleigh.</li>

      <li><strong>Space:</strong> Collect a gift or deliver it at a house.</li>

      <li><strong>Shift:</strong> Activate Rudolph’s 5-second Dash.</li>

      <li><strong>M:</strong> Open or close the map.</li>

      <li><strong>Esc:</strong> Pause the game.</li>

    </ul>

    <p>Carry one gift at a time and deliver it to the house showing the matching symbol.</p>`);

});

 

document.getElementById('helpButton').addEventListener('click', () => {

  showDialog('NEED A HAND?', 'Quick Help',

    `<p>Pick up a gift at a glowing Gift Station, then check the map for the matching house.</p>

     <p>If you are already carrying a gift, deliver it before collecting another one.</p>

     <p>A wrong-house delivery costs <strong>25 points</strong>.</p>`);

});

 

document.getElementById('settingsButton').addEventListener('click', () => {

  showDialog('GAME SETTINGS', 'Settings',

    `<p>Music, sound and falling-snow controls will be added in a later stage.</p>

     <p>The background snow effect is active in this version.</p>`);

});

 

document.getElementById('closeDialog').addEventListener('click', () => dialog.close());

dialog.addEventListener('click', event => {

  if (event.target === dialog) dialog.close();

});