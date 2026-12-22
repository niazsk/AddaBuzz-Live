import React from 'react';
import { createRoot } from 'react-dom/client';
import '../src/index.css';
import '../src/styles/design-system.css';
import '../src/styles/light-theme.css';
import { DownloadApkView } from '../src/components/views/DownloadApkView';

createRoot(document.getElementById('root')!).render(<DownloadApkView />);
