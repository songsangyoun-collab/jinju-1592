// 체험 장소 6곳. 좌표는 OpenStreetMap 기준이며, 현장에서 실제 체험 위치를 정한 뒤 lat/lon 만 고치면 됩니다.
// risk: 실제 장소가 위험해 안쪽에서 떨어져 보는 장면. 자리를 옮길 때는 safety.js 의 위험 구역 밖인지 꼭 확인하세요.
export const SPOTS = [
  { id: 'gate', n: 1, place: '진주성 공북문 앞', title: '평화가 무너진 날', when: '1592년 봄', lat: 35.19045, lon: 128.08010, radius: 28,
    body: '장이 선 성문 앞. 평화로운 하루가 전쟁 소식에 깨지고, 사람들은 성안으로 몸을 피합니다.',
    safety: '관람객과 차가 다니는 길목입니다. 문에서 떨어진 넓은 바닥에 자리를 잡으세요.', load: () => import('./scenes/gate.js') },
  { id: 'statue', n: 2, place: '김시민 장군 동상 앞', title: '장군의 부탁', when: '1592년 가을', lat: 35.18986, lon: 128.08004, radius: 25,
    body: '동상에서 걸어 나온 김시민 장군이 함께 성을 지켜 달라고 청하며 활을 건넵니다.',
    safety: '동상 받침대와 계단에서 3m 이상 떨어져 서세요.', load: () => import('./scenes/statue.js') },
  { id: 'battle', n: 3, place: '성벽', title: '진주대첩', when: '1592년 10월', lat: 35.19040, lon: 128.08180, radius: 30,
    body: '성벽을 기어오르는 왜군을 활로 막아 냅니다. 두 손으로 직접 시위를 당겨 쏩니다.',
    safety: '절대 성벽 위에서 쓰지 마세요. 성벽 안쪽 평지에서, 팔을 뻗어도 닿지 않게 반경 2m를 비우세요.', load: () => import('./scenes/battle.js') },
  { id: 'feast', n: 4, place: '촉석루가 보이는 안쪽 마당', title: '적장들의 연회', when: '1593년 6월', lat: 35.189868, lon: 128.081882, radius: 14, risk: true,
    body: '성이 무너진 뒤, 누각에서는 승리에 취한 연회가 벌어집니다. 그 가운데 논개가 있습니다.',
    safety: '촉석루 위와 난간, 성벽 옆에서는 절대 쓰지 마세요. 누각에서 약 45m 떨어진 성 안쪽 마당에 앉아서 체험합니다.', load: () => import('./scenes/feast.js') },
  { id: 'rock', n: 5, place: '의암 이야기 자리 (성 안쪽 마당)', title: '의로운 바위', when: '1593년 6월', lat: 35.189886, lon: 128.082234, radius: 14, risk: true,
    body: '논개가 왜장을 끌어안고 남강으로 몸을 던집니다. 강물에 꽃을 띄워 넋을 기립니다.',
    safety: '의암, 의암으로 내려가는 계단, 강가에서는 절대 쓰지 마세요. 의암에서 약 80m 떨어진 성 안쪽 마당에 앉고, 안내자가 바로 옆을 지켜야 합니다.', load: () => import('./scenes/rock.js') },
  { id: 'museum', n: 6, place: '국립진주박물관 앞', title: '기억의 등불', when: '오늘', lat: 35.18905, lon: 128.07680, radius: 40,
    body: '논개와 김시민 장군을 다시 만나, 이름 없이 싸운 이들을 위한 등불을 띄웁니다.',
    safety: '계단에서 떨어진 광장 바닥에서 체험하세요.', load: () => import('./scenes/museum.js') },
];

export function meters(a, b) {
  const R = Math.PI / 180, x = (b.lon - a.lon) * R * Math.cos(((a.lat + b.lat) / 2) * R), y = (b.lat - a.lat) * R; return Math.hypot(x, y) * 6371000;
}
