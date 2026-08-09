/**
 * Main Application Orchestrator
 * Connects MediaPipe FaceMesh, Camera, Metrics Engine & UI
 */

import { CameraController } from './camera.js';
import { UIController } from './ui.js';
import { analyzeFacialLandmarks } from './metrics.js';

class AestheticApp {
  constructor() {
    this.videoEl = document.getElementById('webcamFeed');
    this.uploadedImageEl = document.getElementById('uploadedImageDisplay');
    this.ui = new UIController();
    this.camera = new CameraController(this.videoEl);
    
    this.faceMesh = null;
    this.currentLandmarks = null;
    this.isModelLoaded = false;
    this.isAnalyzing = false;
    this.animationFrameId = null;

    this.init();
  }

  async init() {
    this.showLoadingOverlay('Initializing AI Neural Face Mesh Engine...');
    this.bindEvents();

    try {
      await this.initFaceMesh();
      this.hideLoadingOverlay();
      this.ui.drawIdleGuide();

      // Automatically attempt to start camera
      const camResult = await this.camera.startWebcam();
      if (camResult.success) {
        this.startFrameLoop();
      } else {
        this.ui.showToast('Camera unavailable. You can upload a photo instead.', 'info');
      }
    } catch (err) {
      console.error('Failed to initialize MediaPipe FaceMesh:', err);
      this.hideLoadingOverlay();
      this.ui.showToast('Failed to load face detection model. Please check internet connection.', 'error');
    }
  }

  /**
   * Load MediaPipe Face Mesh model via CDN
   */
  async initFaceMesh() {
    return new Promise((resolve, reject) => {
      if (typeof window.FaceMesh === 'undefined') {
        reject(new Error('MediaPipe FaceMesh script not loaded from CDN.'));
        return;
      }

      this.faceMesh = new window.FaceMesh({
        locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`
      });

      this.faceMesh.setOptions({
        maxNumFaces: 1,
        refineLandmarks: true,
        minDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5
      });

      this.faceMesh.onResults((results) => this.onFaceMeshResults(results));

      // Warm up model
      this.isModelLoaded = true;
      resolve();
    });
  }

  /**
   * Continuous animation frame processing loop for live video
   */
  async startFrameLoop() {
    const processFrame = async () => {
      if (this.camera.isStreaming && !this.isAnalyzing && this.videoEl.readyState >= 2) {
        try {
          await this.faceMesh.send({ image: this.videoEl });
        } catch (e) {
          // Ignore transient frame drop errors
        }
      }
      this.animationFrameId = requestAnimationFrame(processFrame);
    };

    if (this.animationFrameId) cancelAnimationFrame(this.animationFrameId);
    this.animationFrameId = requestAnimationFrame(processFrame);
  }

  /**
   * MediaPipe OnResults Callback
   */
  onFaceMeshResults(results) {
    const activeSource = this.camera.getActiveSource();
    if (!activeSource) return;

    if (results.multiFaceLandmarks && results.multiFaceLandmarks.length > 0) {
      this.currentLandmarks = results.multiFaceLandmarks[0];
      this.ui.drawLandmarks(this.currentLandmarks, activeSource.width, activeSource.height);
    } else {
      this.currentLandmarks = null;
      this.ui.clearCanvas();
      this.ui.drawIdleGuide();
    }
  }

  /**
   * Event Listeners Binding
   */
  bindEvents() {
    // Analyze Face Button
    const analyzeBtn = document.getElementById('analyzeBtn');
    if (analyzeBtn) {
      analyzeBtn.addEventListener('click', () => this.handleAnalyzeFace());
    }

    // Retake / Reset Button
    const retakeBtn = document.getElementById('retakeBtn');
    if (retakeBtn) {
      retakeBtn.addEventListener('click', () => this.handleRetake());
    }

    // Camera Switch Button (Mobile)
    const switchCamBtn = document.getElementById('switchCamBtn');
    if (switchCamBtn) {
      switchCamBtn.addEventListener('click', async () => {
        const res = await this.camera.switchCamera();
        if (!res.success) {
          this.ui.showToast(res.error, 'error');
        }
      });
    }

    // Toggle HUD Mesh View Button
    const toggleMeshBtn = document.getElementById('toggleMeshBtn');
    if (toggleMeshBtn) {
      toggleMeshBtn.addEventListener('click', () => {
        this.ui.showMesh = !this.ui.showMesh;
        toggleMeshBtn.classList.toggle('bg-cyan-600', this.ui.showMesh);
        toggleMeshBtn.classList.toggle('text-white', this.ui.showMesh);
        
        const activeSource = this.camera.getActiveSource();
        if (this.currentLandmarks && activeSource) {
          this.ui.drawLandmarks(this.currentLandmarks, activeSource.width, activeSource.height);
        } else {
          this.ui.drawIdleGuide();
        }
      });
    }

    // Image File Upload Input
    const fileInput = document.getElementById('imageFileInput');
    const uploadBtn = document.getElementById('uploadPhotoBtn');
    if (uploadBtn && fileInput) {
      uploadBtn.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', (e) => this.handleFileUpload(e.target.files[0]));
    }

    // Drag and Drop Photo Upload
    const dropZone = document.getElementById('dropZoneContainer');
    if (dropZone) {
      ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, (e) => e.preventDefault(), false);
      });

      dropZone.addEventListener('dragover', () => dropZone.classList.add('border-cyan-400', 'bg-cyan-950/20'));
      dropZone.addEventListener('dragleave', () => dropZone.classList.remove('border-cyan-400', 'bg-cyan-950/20'));
      dropZone.addEventListener('drop', (e) => {
        dropZone.classList.remove('border-cyan-400', 'bg-cyan-950/20');
        const dt = e.dataTransfer;
        if (dt.files && dt.files[0]) {
          this.handleFileUpload(dt.files[0]);
        }
      });
    }

    // Print / Export Report
    const exportBtn = document.getElementById('exportReportBtn');
    if (exportBtn) {
      exportBtn.addEventListener('click', () => {
        window.print();
      });
    }
  }

  /**
   * Action Handler: Analyze Face
   */
  async handleAnalyzeFace() {
    const activeSource = this.camera.getActiveSource();

    if (!activeSource) {
      this.ui.showToast('No active video or uploaded photo available. Please turn on camera or upload an image.', 'warning');
      return;
    }

    // If source is uploaded image, process landmark detection once first
    if (activeSource.isImage) {
      this.showLoadingOverlay('Scanning photo for facial landmarks...');
      try {
        await this.faceMesh.send({ image: activeSource.element });
      } catch (err) {
        console.error('Landmark send error:', err);
      }
      this.hideLoadingOverlay();
    }

    if (!this.currentLandmarks) {
      this.ui.showToast('No face detected in the frame. Please align face clearly or upload a sharp portrait.', 'warning');
      return;
    }

    this.isAnalyzing = true;
    this.camera.pauseStream();

    // Trigger scanning animation effect
    this.ui.triggerLaserScan(() => {
      // Calculate Metrics
      const reportData = analyzeFacialLandmarks(
        this.currentLandmarks,
        activeSource.width,
        activeSource.height
      );

      if (reportData) {
        this.ui.renderReport(reportData);
        this.ui.showToast('Facial feature scoring complete!', 'success');
      } else {
        this.ui.showToast('Error calculating facial metrics. Please retake photo.', 'error');
      }
      this.isAnalyzing = false;
    });
  }

  /**
   * Action Handler: Retake / Scan Again
   */
  async handleRetake() {
    this.isAnalyzing = false;
    this.currentLandmarks = null;
    this.ui.clearCanvas();
    this.ui.drawIdleGuide();

    const reportSection = document.getElementById('reportSection');
    if (reportSection) reportSection.classList.add('hidden');

    // If we were on an uploaded image, reset to webcam if available
    if (this.uploadedImageEl) {
      this.uploadedImageEl.classList.add('hidden');
      this.uploadedImageEl.src = '';
    }
    if (this.videoEl) {
      this.videoEl.classList.remove('hidden');
    }

    const camRes = await this.camera.startWebcam();
    if (camRes.success) {
      this.startFrameLoop();
      this.ui.showToast('Webcam stream restarted.', 'info');
    } else {
      this.ui.showToast('Upload a photo or enable camera permissions to start.', 'info');
    }
  }

  /**
   * Action Handler: File Upload
   */
  async handleFileUpload(file) {
    if (!file) return;

    this.showLoadingOverlay('Loading photo...');
    try {
      const img = await this.camera.loadUploadedImage(file);
      this.videoEl.classList.add('hidden');
      this.uploadedImageEl.src = img.src;
      this.uploadedImageEl.classList.remove('hidden');

      // Process face mesh on uploaded image
      await this.faceMesh.send({ image: img });
      this.hideLoadingOverlay();

      if (this.currentLandmarks) {
        this.ui.showToast('Face detected! Click "Analyze Face" to view detailed report.', 'success');
      } else {
        this.ui.showToast('Image loaded, but no face detected. Try a clear front-facing portrait.', 'warning');
      }
    } catch (err) {
      this.hideLoadingOverlay();
      this.ui.showToast(err.message || 'Failed to load photo.', 'error');
    }
  }

  showLoadingOverlay(msg = 'Processing...') {
    const overlay = document.getElementById('appLoadingOverlay');
    const msgEl = document.getElementById('loadingOverlayMsg');
    if (msgEl) msgEl.textContent = msg;
    if (overlay) overlay.classList.remove('hidden');
  }

  hideLoadingOverlay() {
    const overlay = document.getElementById('appLoadingOverlay');
    if (overlay) overlay.classList.add('hidden');
  }
}

// Instantiate on DOM ready
document.addEventListener('DOMContentLoaded', () => {
  window.aestheticApp = new AestheticApp();
});
