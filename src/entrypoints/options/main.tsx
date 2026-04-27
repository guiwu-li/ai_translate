import React from 'react';
import { createRoot } from 'react-dom/client';
import '../../assets/styles.css';
import { App } from './App';

const root = document.getElementById('root');

if (!root) {
  throw new Error('Options root node not found.');
}

createRoot(root).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

