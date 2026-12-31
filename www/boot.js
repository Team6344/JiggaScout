/* SPDX-License-Identifier: GPL-3.0-only */
if(window.JiggaScoutNativeStatus)window.JiggaScoutStatus(window.JiggaScoutNativeStatus);
followActive();render();
if(!fatal){applyTouch();updateClock();if(typeof setInterval==='function')setInterval(updateClock,1000);}
