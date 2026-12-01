let video, canvas, ctx, localStream;
let poseNet = null, poses = [];
let objectDetector = null, detectedObjects = [];
let audioCtx, alarmInterval, failBgmInterval, ttsInterval = null, analyser, micDataArray;
let wakeLock = null;

// 기기 간 실시간 연결(PeerJS P2P 데이터 + 카메라 영상) 변수
let peer = null;
let conn = null;
let currentRoomCode = null;
let friendConnected = false;

let scheduledAlarmTime = null;
let alarmTriggeredToday = false;

let mediaRecorder;
let audioChunks = [];
let hasCustomRecording = false;
const recordedAudioEl = document.getElementById('recordedAudio');

let isAlarming = false;
let step0Done = false;
let step1Done = false;
let step2Done = false;
let step3Done = false;
let selectedTimeLimit = 60;
let countdown = 60, timerInterval = null;

let loudStreakFrames = 0;
let holdFrames = 0;
let actionCount = 0;
let prevWristX = null;
let waveDirection = 0;
let prevHandsClose = false;

const SHOUT_PROMPTS = [
  '"야!! 1교시 출석 부른다 당장 일어나!!"',
  '"공주님 일어날 시간이야!! 지각하면 기프티콘 쏜다!!"',
  '"너 오늘 지각하면 커피 쏘기로 한 거 잊지 마라!!"',
  '"일어나!! 교수님 지금 강의실 들어오셨다!!"',
  '"눈 떠!! 이미 지각 10분 전이야 당장 튀어나와!!"',
  '"사랑하는 내 친구야!! 제발 눈 좀 떠라!!"'
];

const ROOM_MISSIONS = [
  {
    id: 'bathroom_brush',
    placeName: '화장실 세면대 앞',
    targetObjects: ['sink', 'toothbrush', 'toilet'],
    targetKr: '세면대·칫솔·변기 중 하나',
    step0Desc: '1. 화장실 이동: 카메라에 [세면대·칫솔·변기] 중 하나를 비추세요!',
    step0Done: '✅ 1. 화장실 도착 인증 완료!',
    title: '분노의 양치질 6회',
    step1Desc: '2. 화장실 미션: 얼굴 근처에서 칫솔질하듯 손 6번 흔들기!',
    step1Done: '✅ 2. [화장실 분노의 양치질] 인증 완료!',
    type: 'count',
    target: 6
  },
  {
    id: 'kitchen_water',
    placeName: '주방 / 정수기 앞',
    targetObjects: ['cup', 'bottle'],
    targetKr: '컵 또는 물병',
    step0Desc: '1. 주방 이동: 카메라에 [컵 또는 물병]을 비추세요!',
    step0Done: '✅ 1. 물 마시기 준비 완료! (컵/물병 감지)',
    title: '물 한 잔 3초 원샷',
    step1Desc: '2. 주방 미션: 컵(물병) 든 손을 입(얼굴)에 대고 3초간 마시기!',
    step1Done: '✅ 2. [물 한 잔 원샷] 수분 충전 완료!',
    type: 'hold',
    target: 12
  },
  {
    id: 'desk_stretch',
    placeName: '책상 앞 (공부 공간)',
    targetObjects: ['laptop', 'keyboard', 'book', 'tv'],
    targetKr: '노트북·키보드·책 중 하나',
    step0Desc: '1. 책상 이동: 카메라에 [노트북·키보드·책] 중 하나를 비추세요!',
    step0Done: '✅ 1. 책상 앞 도착 인증 완료!',
    title: '벌떡 만세 3초 얼음',
    step1Desc: '2. 책상 미션: 양팔(손목)을 얼굴 위로 번쩍 들고 버티기!',
    step1Done: '✅ 2. [벌떡 만세 3초 얼음] 기상 완료!',
    type: 'hold',
    target: 12
  },
  {
    id: 'door_boxing',
    placeName: '현관 / 외출 준비 구역',
    targetObjects: ['backpack', 'handbag', 'suitcase'],
    targetKr: '가방(백팩/핸드백)',
    step0Desc: '1. 외출 구역 이동: 카메라에 [가방]을 비추세요!',
    step0Done: '✅ 1. 외출 준비 구역 도착 인증 완료! (가방 감지)',
    title: '잠 깨우기 쉐도우 복싱 6회',
    step1Desc: '2. 외출 미션: 주먹(손목)을 좌우로 6번 휘둘러 펀치 날리기!',
    step1Done: '✅ 2. [쉐도우 복싱 6회] 잠 깨우기 완료!',
    type: 'count',
    target: 6
  },
  {
    id: 'floor_clap',
    placeName: '원룸 중앙 (의자/테이블 앞)',
    targetObjects: ['chair', 'dining table', 'couch'],
    targetKr: '의자 또는 테이블',
    step0Desc: '1. 침대 탈출: 카메라에 [의자 또는 테이블]이 보이게 서세요!',
    step0Done: '✅ 1. 침대 탈출 인증 완료! (의자/테이블 감지)',
    title: '정신 번쩍 물개박수 5회',
    step1Desc: '2. 거실 미션: 카메라 앞에서 양손을 크게 5번 박수치기!',
    step1Done: '✅ 2. [물개박수 5회] 짝짝짝 완료!',
    type: 'count',
    target: 5
  },
  {
    id: 'bathroom_wash',
    placeName: '화장실 / 거울 앞',
    targetObjects: ['sink', 'toilet', 'hair drier'],
    targetKr: '세면대·변기·드라이기 중 하나',
    step0Desc: '1. 화장실 이동: 카메라에 [세면대·변기·드라이기] 중 하나를 비추세요!',
    step0Done: '✅ 1. 화장실 앞 도착 인증 완료!',
    title: '고양이 세수 2초 얼음',
    step1Desc: '2. 거울 미션: 양손(손목)을 얼굴(볼)에 찰싹 대고 2초 버티기!',
    step1Done: '✅ 2. [고양이 세수 2초] 상쾌하게 완료!',
    type: 'hold',
    target: 10
  }
];

let currentMission = ROOM_MISSIONS[0];

function formatTimeLimitLabel(sec) {
  return sec >= 60 ? `${sec / 60}분` : `${sec}초`;
}

// ==========================================
// 1. 기기 간 실시간 연결 (PeerJS P2P 데이터 + 카메라)
// ==========================================
document.getElementById('btnCreateRoom').addEventListener('click', () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let randomCode = '';
  for (let i = 0; i < 4; i++) {
    randomCode += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  document.getElementById('roomCodeInput').value = randomCode;
  createHostRoom(randomCode);
});

document.getElementById('btnJoinRoom').addEventListener('click', () => {
  const code = document.getElementById('roomCodeInput').value.trim().toUpperCase();
  if (code.length < 2) {
    alert('입장할 방 코드 4자리를 입력해주세요!');
    return;
  }
  joinGuestRoom(code);
});

function createHostRoom(code) {
  currentRoomCode = code;
  if (peer) peer.destroy();

  const statusEl = document.getElementById('roomStatusText');
  statusEl.textContent = `⏳ 방 [${code}] 생성 중...`;
  statusEl.style.background = '#fff200';

  const hostPeerId = 'wakeup-alarm-room-' + code;
  peer = new Peer(hostPeerId);

  peer.on('open', () => {
    statusEl.textContent = `✅ 방 [${code}] 생성 완료! 친구 폰에서 코드 입력 후 [입장] 누르세요!`;
  });

  peer.on('connection', (connection) => {
    conn = connection;
    setupPeerConnectionEvents(code);
  });

  peer.on('call', (call) => {
    call.answer(localStream || undefined);
    call.on('stream', (remoteStream) => {
      showFriendCamera(remoteStream);
    });
  });

  peer.on('error', (err) => {
    if (err.type === 'unavailable-id') {
      alert('이미 사용 중인 방 코드입니다. [방 만들기]를 다시 눌러주세요!');
    } else {
      statusEl.textContent = `⚠️ 연결 오류 (${err.type}): 다시 시도해주세요.`;
    }
  });
}

function joinGuestRoom(code) {
  currentRoomCode = code;
  if (peer) peer.destroy();

  const statusEl = document.getElementById('roomStatusText');
  statusEl.textContent = `⏳ 방 [${code}]에 연결하는 중...`;
  statusEl.style.background = '#fff200';

  peer = new Peer();

  peer.on('open', () => {
    const hostPeerId = 'wakeup-alarm-room-' + code;
    conn = peer.connect(hostPeerId, { reliable: true });
    setupPeerConnectionEvents(code);

    if (localStream) {
      const call = peer.call(hostPeerId, localStream);
      call.on('stream', (remoteStream) => {
        showFriendCamera(remoteStream);
      });
    }
  });

  peer.on('call', (call) => {
    call.answer(localStream || undefined);
    call.on('stream', (remoteStream) => {
      showFriendCamera(remoteStream);
    });
  });

  peer.on('error', () => {
    statusEl.textContent = `❌ 방 [${code}]을 찾을 수 없습니다. 코드를 확인하세요!`;
    statusEl.style.background = '#ff9999';
  });
}

function setupPeerConnectionEvents(code) {
  const statusEl = document.getElementById('roomStatusText');

  conn.on('open', () => {
    friendConnected = true;
    statusEl.textContent = `🔥 방 [${code}] 실시간 연결 성공!! (카메라·알람·연대책임 동기화)`;
    statusEl.style.background = '#00ff66';

    if (scheduledAlarmTime) {
      sendRoomSignal('SYNC_ALARM_SCHEDULE', {
        time: scheduledAlarmTime,
        limit: selectedTimeLimit
      });
    }
  });

  conn.on('data', (data) => {
    if (data.type === 'SYNC_ALARM_SCHEDULE') {
      scheduledAlarmTime = data.time;
      selectedTimeLimit = data.limit;
      alarmTriggeredToday = false;

      const limitLabel = formatTimeLimitLabel(selectedTimeLimit);
      document.getElementById('alarmTimeInput').value = data.time;
      document.getElementById('timeLimitSelect').value = String(data.limit);
      document.getElementById('timerStatus').textContent = `제한시간 ${limitLabel}`;
      document.getElementById('guideText').textContent = `🔔 친구가 [${data.time}] (제한 ${limitLabel}) 알람을 예약했습니다! 수면 모드를 켜세요!`;
      alert(`🔔 친구가 [${data.time}] (제한 ${limitLabel}) 알람을 예약하여 내 기기에도 자동 설정되었습니다!`);
    } else if (data.type === 'START_ALARM') {
      if (!isAlarming) {
        triggerLocalAlarm(true);
      }
    } else if (data.type === 'FRIEND_SHOUTED') {
      document.getElementById('guideText').textContent = '📢 친구가 당신을 깨우려고 목청껏 소리쳤습니다!!';
    } else if (data.type === 'FRIEND_MISSION_DONE') {
      step3Done = true;
      const s3 = document.getElementById('step3');
      s3.classList.remove('highlight-random');
      s3.classList.add('done');
      s3.textContent = '✅ 4. 연대책임 인증: 친구도 기상 미션 완료! (실시간)';
      checkAllMissionsDone();
    }
  });

  conn.on('close', () => {
    friendConnected = false;
    statusEl.textContent = `⚠️ 방 [${code}] 친구와의 연결이 끊어졌습니다.`;
    statusEl.style.background = '#ff9999';
    document.getElementById('friendVideo').style.display = 'none';
  });
}

function sendRoomSignal(type, payload = {}) {
  if (conn && conn.open) {
    conn.send({ type, ...payload });
  }
}

function showFriendCamera(remoteStream) {
  const friendVideo = document.getElementById('friendVideo');
  if (friendVideo) {
    friendVideo.srcObject = remoteStream;
    friendVideo.style.display = 'block';
    friendVideo.play().catch(() => {});
  }
}

// ==========================================
// 2. 실시간 시계 & 알람 예약
// ==========================================
document.getElementById('timeLimitSelect').addEventListener('change', (e) => {
  selectedTimeLimit = parseInt(e.target.value, 10);
  if (!isAlarming) {
    document.getElementById('timerStatus').textContent = `제한시간 ${formatTimeLimitLabel(selectedTimeLimit)}`;
  }
});

setInterval(() => {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  const currentHHMM = `${hh}:${mm}`;

  const clockEl = document.getElementById('clockDisplay');
  if (scheduledAlarmTime) {
    clockEl.textContent = `현재 시각: ${hh}:${mm}:${ss} | 🔔 예약: ${scheduledAlarmTime} (${formatTimeLimitLabel(selectedTimeLimit)})`;
  } else {
    clockEl.textContent = `현재 시각: ${hh}:${mm}:${ss} | 예약된 알람 없음`;
  }

  if (scheduledAlarmTime && currentHHMM === scheduledAlarmTime && !alarmTriggeredToday && !isAlarming) {
    alarmTriggeredToday = true;
    triggerLocalAlarm(false);
  }

  if (scheduledAlarmTime && currentHHMM !== scheduledAlarmTime) {
    alarmTriggeredToday = false;
  }
}, 1000);

document.getElementById('btnSetAlarm').addEventListener('click', () => {
  const timeVal = document.getElementById('alarmTimeInput').value;
  selectedTimeLimit = parseInt(document.getElementById('timeLimitSelect').value, 10);
  if (!timeVal) return alert('기상할 시간을 선택해주세요!');

  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();

  scheduledAlarmTime = timeVal;
  alarmTriggeredToday = false;
  const limitLabel = formatTimeLimitLabel(selectedTimeLimit);
  document.getElementById('timerStatus').textContent = `제한시간 ${limitLabel}`;

  if (friendConnected) {
    sendRoomSignal('SYNC_ALARM_SCHEDULE', {
      time: timeVal,
      limit: selectedTimeLimit
    });
    document.getElementById('guideText').textContent = `⏰ [${timeVal}] (${limitLabel}) 예약 완료 & 친구 기기에도 자동 동기화됨!`;
    alert(`⏰ ${timeVal} (제한시간 ${limitLabel}) 알람이 예약되었으며,\n연결된 친구 화면에도 똑같이 자동 예약되었습니다!`);
  } else {
    document.getElementById('guideText').textContent = `⏰ [${timeVal}] (제한 ${limitLabel}) 예약 완료! 수면 대기 모드를 켜세요!`;
    alert(`⏰ ${timeVal} (제한시간 ${limitLabel}) 알람이 예약되었습니다!\n⚠️ 반드시 기기 볼륨이 켜져 있는지 확인해주세요!`);
  }
});

document.getElementById('btnSleep').addEventListener('click', startStandbyMode);
document.getElementById('btnAlarm').addEventListener('click', () => triggerLocalAlarm(false));
document.getElementById('btnSim').addEventListener('click', handleSimButton);

document.getElementById('btnClosePenalty').addEventListener('click', () => {
  document.getElementById('penaltyModalBackdrop').style.display = 'none';
  stopFailBgm();
});

document.getElementById('btnRecStart').addEventListener('click', startRecording);
document.getElementById('btnRecStop').addEventListener('click', stopRecording);
document.getElementById('btnRecPlay').addEventListener('click', () => {
  recordedAudioEl.loop = false;
  recordedAudioEl.play();
});

// ==========================================
// 3. 수면 대기 모드 & 카메라/사물·포즈 AI 사전 로드
// ==========================================
async function startStandbyMode() {
  const guideText = document.getElementById('guideText');
  const wakeBadge = document.getElementById('wakeLockStatus');
  const aiBadge = document.getElementById('aiStatus');

  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') await audioCtx.resume();

  guideText.textContent = '⏳ 카메라와 AI 모델을 준비하는 중...';

  try {
    if ('wakeLock' in navigator) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeBadge.textContent = '수면모드 ON';
      wakeBadge.classList.add('active');
    } else {
      wakeBadge.textContent = '수면모드 미지원';
    }
  } catch (err) {
    wakeBadge.textContent = '수면모드 제한됨';
  }

  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('https:// 주소에서만 카메라가 작동합니다.');
    }

    const constraints = {
      video: { facingMode: 'user' },
      audio: true
    };

    try {
      localStream = await navigator.mediaDevices.getUserMedia(constraints);
    } catch (e) {
      localStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
    }

    video = document.getElementById('video');
    canvas = document.getElementById('canvas');
    ctx = canvas.getContext('2d');
    video.srcObject = localStream;

    video.onloadeddata = async () => {
      await video.play();
      video.width = video.videoWidth || 480;
      video.height = video.videoHeight || 640;
      canvas.width = video.width;
      canvas.height = video.height;

      if (friendConnected && conn && peer && localStream) {
        const call = peer.call(conn.peer, localStream);
        call.on('stream', (remoteStream) => {
          showFriendCamera(remoteStream);
        });
      }

      if (typeof ml5 !== 'undefined') {
        objectDetector = ml5.objectDetector('cocossd', () => {
          aiBadge.textContent = '사물 AI ON (포즈 준비 중...)';

          poseNet = ml5.poseNet(video, () => {
            aiBadge.textContent = '사물·포즈 AI ON';
            aiBadge.classList.add('active');
            guideText.textContent = scheduledAlarmTime
              ? `😴 수면 대기 중... [${scheduledAlarmTime}]에 자동으로 알람이 울립니다!`
              : '준비 완료! [2. (시연용) 즉시 알람]을 누르거나 시간을 예약하세요!';
          });

          poseNet.on('pose', (results) => {
            if (isAlarming && step0Done && !step1Done) {
              poses = results;
              drawVisuals();
              if (poses.length > 0) {
                evaluateMotionMission(poses[0].pose);
              } else {
                document.getElementById('guideText').textContent = '⚠️ 카메라에 얼굴과 상반신이 보이도록 나와주세요!';
              }
            }
          });

          detectObjectsLoop();
        });
      }
      if (localStream.getAudioTracks().length > 0) {
        initMicrophone(localStream);
        setupRecorder(localStream);
      }
    };
  } catch (err) {
    aiBadge.textContent = '카메라 오류';
    guideText.textContent = '오류: ' + err.message;
    alert('카메라 실행 오류:\n' + err.message);
  }
}

function detectObjectsLoop() {
  if (isAlarming && !step0Done && objectDetector) {
    objectDetector.detect(video, (err, results) => {
      if (!err && results) {
        detectedObjects = results;
        drawVisuals();
        processStep0ObjectCheck();
      }
      if (!step0Done) {
        setTimeout(detectObjectsLoop, 200);
      }
    });
  } else if (!step0Done) {
    setTimeout(detectObjectsLoop, 400);
  }
}

function activatePoseNetOnly() {
  const aiBadge = document.getElementById('aiStatus');
  const guideText = document.getElementById('guideText');

  detectedObjects = [];
  poses = [];
  prevWristX = null;
  waveDirection = 0;

  aiBadge.textContent = '포즈 AI ON';
  guideText.textContent = `🔥 장소 통과! 이제 [${currentMission.title}] 시작하세요!`;
}

function drawVisuals() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (isAlarming && !step0Done) {
    detectedObjects.forEach((obj) => {
      if (obj.label !== 'person' && obj.confidence > 0.4) {
        ctx.strokeStyle = '#00ff66';
        ctx.lineWidth = 3;
        ctx.strokeRect(obj.x, obj.y, obj.width, obj.height);

        ctx.save();
        ctx.scale(-1, 1);
        ctx.fillStyle = '#00ff66';
        ctx.fillRect(-(obj.x + obj.width), obj.y - 22, 115, 22);
        ctx.fillStyle = '#111111';
        ctx.font = 'bold 13px sans-serif';
        ctx.fillText(`${obj.label} (${Math.round(obj.confidence * 100)}%)`, -(obj.x + obj.width) + 4, obj.y - 6);
        ctx.restore();
      }
    });
  }

  if (step0Done && poses.length > 0) {
    const pose = poses[0].pose;
    pose.keypoints.forEach((kp) => {
      if (kp.score > 0.05) {
        ctx.beginPath();
        ctx.arc(kp.position.x, kp.position.y, 7, 0, 2 * Math.PI);
        if (kp.part === 'leftWrist' || kp.part === 'rightWrist') {
          ctx.fillStyle = '#fff200';
          ctx.strokeStyle = '#111111';
        } else {
          ctx.fillStyle = '#ff0055';
          ctx.strokeStyle = '#ffffff';
        }
        ctx.lineWidth = 2.5;
        ctx.fill();
        ctx.stroke();
      }
    });
  }
}

function processStep0ObjectCheck() {
  const locBadge = document.getElementById('locationBadge');
  const foundLabels = detectedObjects
    .filter((o) => o.label !== 'person' && o.confidence > 0.4)
    .map((o) => o.label);

  const hasTargetObject = foundLabels.some((label) => currentMission.targetObjects.includes(label));

  if (hasTargetObject) {
    completeStep0(currentMission.step0Done);
  } else {
    const seenText = foundLabels.length > 0 ? `감지됨: ${foundLabels.join(', ')}` : '사물 찾는 중...';
    locBadge.textContent = `📍 [${currentMission.targetKr}] 비추세요 (${seenText})`;
    locBadge.classList.remove('verified');
  }
}

function completeStep0(doneText) {
  step0Done = true;
  prevWristX = null;
  waveDirection = 0;

  const locBadge = document.getElementById('locationBadge');
  locBadge.textContent = `✅ [${currentMission.placeName}] 인증 완료!`;
  locBadge.classList.add('verified');

  const s0 = document.getElementById('step0');
  s0.classList.remove('highlight-random');
  s0.classList.add('done');
  s0.textContent = doneText;

  const s1 = document.getElementById('step1');
  s1.classList.add('highlight-random');

  activatePoseNetOnly();
}

function getHeadCenter(pose) {
  const headParts = [pose.nose, pose.leftEye, pose.rightEye, pose.leftEar, pose.rightEar];
  let sumX = 0, sumY = 0, count = 0;
  headParts.forEach((p) => {
    if (p && p.score > 0.05) {
      sumX += p.x;
      sumY += p.y;
      count++;
    }
  });
  if (count === 0) return { x: canvas.width / 2, y: canvas.height / 2 };
  return { x: sumX / count, y: sumY / count };
}

function evaluateMotionMission(pose) {
  const head = getHeadCenter(pose);
  const lw = pose.leftWrist;
  const rw = pose.rightWrist;
  let matchedNow = false;

  switch (currentMission.id) {
    case 'desk_stretch':
      if (lw.y < head.y + 20 && rw.y < head.y + 20) {
        matchedNow = true;
      } else {
        document.getElementById('guideText').textContent = '🙌 노란 점(손목) 2개를 얼굴 높이 위로 만세하세요!';
        return;
      }
      break;

    case 'door_boxing':
      {
        const activeWrist = (lw.score > rw.score) ? lw : rw;
        if (prevWristX !== null) {
          const diffX = activeWrist.x - prevWristX;
          if (diffX > 12 && waveDirection !== 1) {
            waveDirection = 1;
            actionCount++;
            prevWristX = activeWrist.x;
          } else if (diffX < -12 && waveDirection !== -1) {
            waveDirection = -1;
            actionCount++;
            prevWristX = activeWrist.x;
          }
        } else {
          prevWristX = activeWrist.x;
        }
      }
      break;

    case 'bathroom_wash':
      {
        const dL = Math.hypot(lw.x - head.x, lw.y - head.y);
        const dR = Math.hypot(rw.x - head.x, rw.y - head.y);
        const minDist = Math.min(dL, dR);
        const limit = canvas.width * 0.45;

        if (minDist < limit) {
          matchedNow = true;
        } else {
          document.getElementById('guideText').textContent = '🧴 노란 점(손목)을 얼굴(볼)에 찰싹 가져다 대세요!';
          return;
        }
      }
      break;

    case 'kitchen_water':
      {
        const dL = Math.hypot(lw.x - head.x, lw.y - head.y);
        const dR = Math.hypot(rw.x - head.x, rw.y - head.y);
        const minDist = Math.min(dL, dR);
        const limit = canvas.width * 0.45;

        if (minDist < limit) {
          matchedNow = true;
        } else {
          document.getElementById('guideText').textContent = '🥤 노란 점(손목)을 얼굴(입) 가까이 가져다 대세요!';
          return;
        }
      }
      break;

    case 'bathroom_brush':
      {
        const dL = Math.hypot(lw.x - head.x, lw.y - head.y);
        const dR = Math.hypot(rw.x - head.x, rw.y - head.y);
        const limit = canvas.width * 0.48;
        const activeWrist = (dL < dR) ? lw : rw;
        const minDist = Math.min(dL, dR);

        if (minDist < limit) {
          if (prevWristX !== null) {
            const diffX = activeWrist.x - prevWristX;
            if (diffX > 6 && waveDirection !== 1) {
              waveDirection = 1;
              actionCount++;
              prevWristX = activeWrist.x;
            } else if (diffX < -6 && waveDirection !== -1) {
              waveDirection = -1;
              actionCount++;
              prevWristX = activeWrist.x;
            }
          } else {
            prevWristX = activeWrist.x;
          }
        } else {
          prevWristX = null;
          waveDirection = 0;
          document.getElementById('guideText').textContent = `🪥 손을 얼굴(입) 가까이 대고 좌우로 흔드세요!`;
          return;
        }
      }
      break;

    case 'floor_clap':
      {
        const handDist = Math.hypot(lw.x - rw.x, lw.y - rw.y);
        const closeThreshold = canvas.width * 0.32;
        const openThreshold = canvas.width * 0.36;

        if (!prevHandsClose && handDist < closeThreshold) {
          prevHandsClose = true;
          actionCount++;
        } else if (prevHandsClose && handDist > openThreshold) {
          prevHandsClose = false;
        }
      }
      break;
  }

  if (currentMission.type === 'hold') {
    if (matchedNow) {
      holdFrames++;
      const pct = Math.min(100, Math.round((holdFrames / currentMission.target) * 100));
      document.getElementById('guideText').textContent = `🔥 [${currentMission.title}] 성공 중... ${pct}% (그대로 유지!)`;
      if (holdFrames >= currentMission.target) finishStep1();
    } else {
      holdFrames = Math.max(0, holdFrames - 1);
    }
  } else if (currentMission.type === 'count') {
    document.getElementById('guideText').textContent = `🔥 [${currentMission.title}] 성공 카운트: (${actionCount} / ${currentMission.target}회)`;
    if (actionCount >= currentMission.target) finishStep1();
  }
}

function finishStep1() {
  step1Done = true;
  loudStreakFrames = 0;

  const s1 = document.getElementById('step1');
  s1.classList.remove('highlight-random');
  s1.classList.add('done');
  s1.textContent = currentMission.step1Done;

  const randomShout = SHOUT_PROMPTS[Math.floor(Math.random() * SHOUT_PROMPTS.length)];
  document.getElementById('shoutPromptQuote').textContent = randomShout;
  document.getElementById('shoutPromptBox').style.display = 'block';

  const s2 = document.getElementById('step2');
  s2.classList.add('highlight-random');
  s2.textContent = `3. 친구 깨우기: ${randomShout} 크게 외치기!`;

  document.getElementById('guideText').textContent = '📢 2단계 통과! 이제 아래 제시어 멘트를 75dB 이상 크게 외치세요!';
}

// ==========================================
// 4. 녹음 & 고함 데시벨(75 이상 지속) 감지
// ==========================================
function setupRecorder(stream) {
  if (typeof MediaRecorder === 'undefined') return;
  const audioOnlyStream = new MediaStream(stream.getAudioTracks());

  let mimeType = '';
  if (MediaRecorder.isTypeSupported('audio/webm')) mimeType = 'audio/webm';
  else if (MediaRecorder.isTypeSupported('audio/mp4')) mimeType = 'audio/mp4';

  mediaRecorder = mimeType
    ? new MediaRecorder(audioOnlyStream, { mimeType })
    : new MediaRecorder(audioOnlyStream);

  mediaRecorder.ondataavailable = (e) => {
    if (e.data.size > 0) audioChunks.push(e.data);
  };

  mediaRecorder.onstop = () => {
    const audioBlob = new Blob(audioChunks, { type: mimeType || 'audio/mp4' });
    recordedAudioEl.src = URL.createObjectURL(audioBlob);
    hasCustomRecording = true;

    document.getElementById('recordStatus').textContent = '✅ 오늘의 잔소리 저장 완료!';
    document.getElementById('btnRecPlay').disabled = false;
  };
}

function startRecording() {
  if (!mediaRecorder) {
    alert('먼저 [1. 수면 대기 모드]를 눌러 마이크를 켜주세요!');
    return;
  }
  audioChunks = [];
  mediaRecorder.start();
  const btnStart = document.getElementById('btnRecStart');
  btnStart.classList.add('recording');
  btnStart.textContent = '● 녹음 중...';
  document.getElementById('btnRecStop').disabled = false;
  document.getElementById('recordStatus').textContent = '🎙️ 친구를 깨울 잔소리를 외치세요!';
}

function stopRecording() {
  if (mediaRecorder && mediaRecorder.state === 'recording') {
    mediaRecorder.stop();
    const btnStart = document.getElementById('btnRecStart');
    btnStart.classList.remove('recording');
    btnStart.textContent = '● 다시 녹음';
    document.getElementById('btnRecStop').disabled = true;
  }
}

function initMicrophone(stream) {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  const source = audioCtx.createMediaStreamSource(stream);
  analyser = audioCtx.createAnalyser();
  analyser.fftSize = 256;
  source.connect(analyser);
  micDataArray = new Uint8Array(analyser.frequencyBinCount);

  function monitorVolume() {
    analyser.getByteFrequencyData(micDataArray);
    let sum = 0;
    for (let i = 0; i < micDataArray.length; i++) sum += micDataArray[i];
    const average = Math.round(sum / micDataArray.length);

    document.getElementById('micFill').style.width = Math.min(100, average) + '%';
    document.getElementById('dbValue').textContent = average;

    if (isAlarming && step0Done && step1Done && !step2Done) {
      if (average >= 75) {
        loudStreakFrames++;
        const shoutPct = Math.min(100, Math.round((loudStreakFrames / 12) * 100));
        document.getElementById('guideText').textContent = `🔥 목청 인정! 그대로 더 크게 외치세요... ${shoutPct}%`;

        if (loudStreakFrames >= 12) {
          completeStep2Shout();
        }
      } else {
        loudStreakFrames = Math.max(0, loudStreakFrames - 1);
      }
    }
    requestAnimationFrame(monitorVolume);
  }
  monitorVolume();
}

function completeStep2Shout() {
  step2Done = true;
  document.getElementById('shoutPromptBox').style.display = 'none';

  const s2 = document.getElementById('step2');
  s2.classList.remove('highlight-random');
  s2.classList.add('done');
  s2.textContent = '✅ 3. 친구 깨우기 고함 전송 완료!';

  sendRoomSignal('FRIEND_SHOUTED');
  sendRoomSignal('FRIEND_MISSION_DONE');

  if (friendConnected && !step3Done) {
    const s3 = document.getElementById('step3');
    s3.classList.add('highlight-random');
    document.getElementById('guideText').textContent = '🚨 [연대책임제] 친구가 미션을 끝낼 때까지 알람이 계속 울립니다!!';
  } else if (!friendConnected) {
    const s3 = document.getElementById('step3');
    s3.classList.add('highlight-random');
    document.getElementById('guideText').textContent = '📢 내 미션 완료! (솔로 시연 중이면 아래 패스 버튼으로 마무리)';
  }

  checkAllMissionsDone();
}

// ==========================================
// 5. 알람 발동 (긴 사이렌 + TTS) & 승자/패자 결과 분기
// ==========================================
function triggerLocalAlarm(fromRemote = false) {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();

  stopFailBgm();
  document.getElementById('penaltyModalBackdrop').style.display = 'none';
  document.getElementById('shoutPromptBox').style.display = 'none';

  if (!fromRemote) {
    sendRoomSignal('START_ALARM');
  }

  let nextIdx = Math.floor(Math.random() * ROOM_MISSIONS.length);
  if (ROOM_MISSIONS.length > 1 && ROOM_MISSIONS[nextIdx].id === currentMission.id) {
    nextIdx = (nextIdx + 1) % ROOM_MISSIONS.length;
  }
  currentMission = ROOM_MISSIONS[nextIdx];

  selectedTimeLimit = parseInt(document.getElementById('timeLimitSelect').value, 10) || 60;
  countdown = selectedTimeLimit;

  isAlarming = true;
  step0Done = false; step1Done = false; step2Done = false; step3Done = false;
  holdFrames = 0;
  actionCount = 0;
  loudStreakFrames = 0;
  prevWristX = null;
  waveDirection = 0;
  prevHandsClose = false;

  if (!objectDetector && typeof ml5 !== 'undefined' && video) {
    objectDetector = ml5.objectDetector('cocossd', () => {
      detectObjectsLoop();
    });
  } else {
    detectObjectsLoop();
  }

  document.getElementById('locationBadge').classList.remove('verified');
  document.getElementById('locationBadge').textContent = `📍 [${currentMission.targetKr}] 찾는 중...`;

  const s0 = document.getElementById('step0');
  s0.className = 'mission-step highlight-random';
  s0.textContent = currentMission.step0Desc;

  const s1 = document.getElementById('step1');
  s1.className = 'mission-step';
  s1.textContent = currentMission.step1Desc;

  const s2 = document.getElementById('step2');
  s2.className = 'mission-step';
  s2.textContent = '3. 친구 깨우기: 제시어 멘트를 75dB 이상 크게 외치기!';

  const s3 = document.getElementById('step3');
  s3.className = 'mission-step';
  s3.textContent = '4. 연대책임 인증: 둘 다 기상 미션 완료해야 알람 해제!';

  document.getElementById('guideText').textContent = `🚨 당첨: [${currentMission.placeName}] 가서 [${currentMission.targetKr}] 비추세요!`;

  const timerBadge = document.getElementById('timerStatus');
  timerBadge.classList.remove('active');
  timerBadge.classList.add('alarming');
  const initMin = Math.floor(countdown / 60);
  const initSec = countdown % 60;
  timerBadge.textContent = initMin > 0 ? `남은시간 ${initMin}분 ${initSec}초` : `남은시간 ${initSec}초`;

  stopAllAlarmSounds();

  if (hasCustomRecording) {
    recordedAudioEl.loop = true;
    recordedAudioEl.currentTime = 0;
    recordedAudioEl.play();
  } else {
    playAnnoyingSiren();
    alarmInterval = setInterval(playAnnoyingSiren, 1800);

    speakAnnoyingVoice();
    ttsInterval = setInterval(speakAnnoyingVoice, 3500);
  }

  clearInterval(timerInterval);
  timerInterval = setInterval(() => {
    countdown--;
    const min = Math.floor(countdown / 60);
    const sec = countdown % 60;
    timerBadge.textContent = min > 0 ? `남은시간 ${min}분 ${sec}초` : `남은시간 ${sec}초`;

    if (countdown <= 0) {
      clearInterval(timerInterval);
      stopAllAlarmSounds();
      isAlarming = false;
      timerBadge.classList.remove('alarming');
      document.getElementById('shoutPromptBox').style.display = 'none';

      const modalBackdrop = document.getElementById('penaltyModalBackdrop');
      const modalBox = modalBackdrop.querySelector('.penalty-modal');
      const modalBadge = modalBackdrop.querySelector('.modal-badge');
      const modalTitle = modalBackdrop.querySelector('.modal-title');
      const modalBody = modalBackdrop.querySelector('.modal-body');
      const closeBtn = document.getElementById('btnClosePenalty');

      if (step0Done && step1Done && step2Done) {
        document.getElementById('guideText').textContent = '🎉 미션 완수! 친구 지각으로 기프티콘 획득 확정!!';

        modalBox.style.background = 'linear-gradient(135deg, #00c853 0%, #ffd600 50%, #00b0ff 100%)';
        modalBadge.textContent = '🎉 연대책임 생존자 당첨 🎉';
        modalTitle.innerHTML = '축하합니다!!<br>기프티콘 제공 받습니다!!';
        modalBody.innerHTML = `
          본인은 제한시간 내에 3단계 미션을 완수했습니다!<br>
          늦잠 잔 친구에게 오늘 1교시 전까지<br>
          <span class="modal-highlight" style="color:#008a3e;">1500원 이하 기프티콘</span><br>
          을 당당히 받아내십시오!! (따봉)
        `;
        closeBtn.textContent = '🥳 신나게 기프티콘 받으러 가기';

        modalBackdrop.style.display = 'flex';
        playSuccessFanfare();
      } else {
        document.getElementById('guideText').textContent = '😭 우째.. 시간 초과! 1500원 이하 기프티콘 당첨!';

        modalBox.style.background = 'linear-gradient(135deg, #ff0033 0%, #ff9900 50%, #9900ff 100%)';
        modalBadge.textContent = '🚨 우째.. 늦잠 확정 🚨';
        modalTitle.innerHTML = '왕짜증!!<br>기상 실패 패널티 당첨!!';
        modalBody.innerHTML = `
          제한시간 안에 일어나지 못했습니다;;<br>
          오늘 1교시 전까지 친구에게<br>
          <span class="modal-highlight" style="color:#ff0033;">1500원 이하 기프티콘</span><br>
          을 즉시 상납하십시오!! (따봉)
        `;
        closeBtn.textContent = '😭 눈물 머금고 닫기';

        modalBackdrop.style.display = 'flex';
        startFailBgm();
      }
    }
  }, 1000);
}

function playAnnoyingSiren() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();

  const now = audioCtx.currentTime;
  const duration = 1.75;
  const baseRatios = [1.0, 1.015];

  baseRatios.forEach((ratio) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(420 * ratio, now);
    osc.frequency.exponentialRampToValueAtTime(1350 * ratio, now + 0.85);
    osc.frequency.exponentialRampToValueAtTime(520 * ratio, now + duration);

    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.08);
    gain.gain.setValueAtTime(0.32, now + duration - 0.12);
    gain.gain.linearRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start(now);
    osc.stop(now + duration);
  });
}

function speakAnnoyingVoice() {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();

  const lines = [
    '야! 일어나! 지각이야! 기프티콘 쏜다!',
    '공주님 일어날 시간이에요! 당장 눈 떠!',
    '출석 부른다! 침대에서 안 나오면 천오백원 날아간다!',
    '일어나라! 친구가 너 때문에 알람 못 끄고 있다!'
  ];
  const utter = new SpeechSynthesisUtterance(lines[Math.floor(Math.random() * lines.length)]);
  utter.lang = 'ko-KR';
  utter.pitch = 1.6;
  utter.rate = 1.35;
  utter.volume = 1.0;
  window.speechSynthesis.speak(utter);
}

function playSuccessFanfare() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();

  const notes = [
    { freq: 523.25, time: 0.0, dur: 0.14 },
    { freq: 659.25, time: 0.15, dur: 0.14 },
    { freq: 783.99, time: 0.30, dur: 0.14 },
    { freq: 1046.50, time: 0.46, dur: 0.45 },
    { freq: 783.99, time: 0.95, dur: 0.15 },
    { freq: 1046.50, time: 1.12, dur: 0.70 }
  ];

  const now = audioCtx.currentTime;
  notes.forEach((n) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(n.freq, now + n.time);

    gain.gain.setValueAtTime(0.28, now + n.time);
    gain.gain.exponentialRampToValueAtTime(0.01, now + n.time + n.dur);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now + n.time);
    osc.stop(now + n.time + n.dur);
  });
}

function playFailMelodyOnce() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();

  const notes = [
    { freq: 293.66, time: 0.0, dur: 0.25 },
    { freq: 277.18, time: 0.3, dur: 0.25 },
    { freq: 261.63, time: 0.6, dur: 0.25 },
    { freq: 246.94, time: 0.9, dur: 0.85 }
  ];

  const now = audioCtx.currentTime;
  notes.forEach((n) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(n.freq, now + n.time);

    if (n.dur > 0.5) {
      osc.frequency.linearRampToValueAtTime(n.freq - 18, now + n.time + n.dur);
    }

    gain.gain.setValueAtTime(0.25, now + n.time);
    gain.gain.exponentialRampToValueAtTime(0.01, now + n.time + n.dur);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now + n.time);
    osc.stop(now + n.time + n.dur);
  });
}

function startFailBgm() {
  stopFailBgm();
  playFailMelodyOnce();
  failBgmInterval = setInterval(playFailMelodyOnce, 2200);
}

function stopFailBgm() {
  clearInterval(failBgmInterval);
}

function stopAllAlarmSounds() {
  clearInterval(alarmInterval);
  clearInterval(ttsInterval);
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  recordedAudioEl.pause();
  recordedAudioEl.currentTime = 0;
}

function handleSimButton() {
  if (!isAlarming) {
    alert('먼저 알람이 울리도록 하거나 [2. (시연용) 즉시 알람]을 눌러주세요!');
    return;
  }
  if (!step0Done) {
    completeStep0(`✅ 1. [${currentMission.placeName}] 시연 패스 완료!`);
    return;
  }
  if (!step1Done) {
    finishStep1();
    return;
  }
  if (!step2Done) {
    completeStep2Shout();
    return;
  }

  step3Done = true;
  const s3 = document.getElementById('step3');
  s3.classList.remove('highlight-random');
  s3.classList.add('done');
  s3.textContent = '✅ 4. 연대책임 인증: 친구도 기상 완료! (따봉)';
  checkAllMissionsDone();
}

function checkAllMissionsDone() {
  if (step0Done && step1Done && step2Done && step3Done) {
    isAlarming = false;
    clearInterval(timerInterval);
    stopAllAlarmSounds();
    playSuccessFanfare();

    const timerBadge = document.getElementById('timerStatus');
    timerBadge.classList.remove('alarming');
    timerBadge.classList.add('active');
    timerBadge.textContent = '기상 성공!';
    document.getElementById('guideText').textContent = '🎉 고오맙다 (따봉) 연대책임 완수! 둘 다 지각 면제입니다!!';
  }

  // ==========================================
// 6. 볼륨 꼼수 차단 & 탭 이탈 방지 장치
// ==========================================

// 1) 알람 울리는 중 브라우저/앱 종료·새로고침 경고창 띄우기
window.addEventListener('beforeunload', (e) => {
  if (isAlarming) {
    e.preventDefault();
    e.returnValue = '🚨 아직 기상 미션을 완료하지 않았습니다! 나가면 기프티콘 패널티가 확정됩니다!';
    return e.returnValue;
  }
});

// 2) 0.2초마다 녹음 오디오 음소거 해제 및 최대 볼륨(1.0) 강제 고정 + AudioContext 자동 복구
setInterval(() => {
  if (isAlarming) {
    if (recordedAudioEl) {
      recordedAudioEl.muted = false;
      recordedAudioEl.volume = 1.0;
      if (hasCustomRecording && recordedAudioEl.paused) {
        recordedAudioEl.play().catch(() => {});
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
  }
}, 200);
}