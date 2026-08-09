/**
 * Camera Stream & Image Input Module
 * Handles getUserMedia webcam stream, device switching, and file upload fallbacks.
 */

export class CameraController {
  constructor(videoElement, onFrameCallback) {
    this.video = videoElement;
    this.onFrameCallback = onFrameCallback;
    this.stream = null;
    this.isStreaming = false;
    this.currentImage = null; // Stored HTMLImageElement if user uploaded photo
    this.facingMode = 'user'; // 'user' or 'environment'
  }

  /**
   * Request webcam access and attach to video element
   */
  async startWebcam() {
    this.stopWebcam();
    this.currentImage = null;

    try {
      const constraints = {
        video: {
          facingMode: this.facingMode,
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      };

      this.stream = await navigator.mediaDevices.getUserMedia(constraints);
      this.video.srcObject = this.stream;

      return new Promise((resolve) => {
        this.video.onloadedmetadata = () => {
          this.video.play();
          this.isStreaming = true;
          resolve({ success: true });
        };
      });
    } catch (err) {
      console.warn('Webcam permission error or device unavailable:', err);
      this.isStreaming = false;
      return {
        success: false,
        error: err.name === 'NotAllowedError' ? 'Camera permission denied.' : 'Camera not found or in use.'
      };
    }
  }

  /**
   * Stop active webcam stream
   */
  stopWebcam() {
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }
    this.isStreaming = false;
    this.video.srcObject = null;
  }

  /**
   * Pause live video feed (for freeze frame during analysis)
   */
  pauseStream() {
    if (this.video && this.isStreaming) {
      this.video.pause();
    }
  }

  /**
   * Resume live video feed
   */
  resumeStream() {
    if (this.video && this.isStreaming) {
      this.video.play();
    }
  }

  /**
   * Toggle between front and back camera (for mobile)
   */
  async switchCamera() {
    this.facingMode = this.facingMode === 'user' ? 'environment' : 'user';
    return await this.startWebcam();
  }

  /**
   * Load uploaded image file and prepare for analysis
   * @param {File} file 
   */
  async loadUploadedImage(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith('image/')) {
        reject(new Error('Invalid image file.'));
        return;
      }

      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          this.stopWebcam();
          this.currentImage = img;
          resolve(img);
        };
        img.onerror = () => reject(new Error('Failed to load image.'));
        img.src = e.target.result;
      };
      reader.onerror = () => reject(new Error('Failed to read file.'));
      reader.readAsDataURL(file);
    });
  }

  /**
   * Get current active source element for MediaPipe (either video or image)
   */
  getActiveSource() {
    if (this.currentImage) {
      return { element: this.currentImage, width: this.currentImage.width, height: this.currentImage.height, isImage: true };
    }
    if (this.isStreaming && this.video.videoWidth > 0) {
      return { element: this.video, width: this.video.videoWidth, height: this.video.videoHeight, isImage: false };
    }
    return null;
  }
}
