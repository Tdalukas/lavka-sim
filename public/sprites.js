// Hand-drawn sprites on a small square grid. Each symbol is one colour.
const palette = {
  '#':'#312d39', b:'#8a4c30', t:'#c87636', o:'#f09c3c', y:'#ffcf52', c:'#ffe595',
  w:'#fffce5', r:'#ed5143', d:'#aa3736', p:'#fa9b82', h:'#ffc29a', s:'#dc8466',
  a:'#a5eaff', u:'#509ae2', n:'#3261a9', G:'#186c53', g:'#42af6a', l:'#a7df62',
  j:'#59416a', f:'#ee82a8', k:'#f9b5cd', e:'#d8ebef', m:'#8c99a5'
}
const sprites = {
  logo:[
    '...##########...', '..#wwwwwwwwww#..','..############..',
    '..#rrwwrrwwrr#..','.#prwwwrrwwwrp#.','.#rrwwwrrwwwrr#.',
    '#rrrwwwrrwwwrrr#','#dddeeeddeeeddd#','.##b###bb###b##.',
    '..#yccccccccy#..','..#y####c###y#..','..#y#aunb#any#..',
    '..#y#unub#nuy#..','..#y#nnyb###y#..','..#o#nn#boooo#..','.##############.'
  ],
  coin:['....#####....','..##yyyyy##..','.#ycwwwwwyo#.','.#ycyyyycyo#.',
    '#ycyyoyoytyo#','#ycyocccotyo#','#ycyyoctytyo#','#ycyyoctytyo#',
    '#oyyocccotyo#','.#oyyyoyyto#.','.#ooyyyytoo#.','..##ooooo##..','....#####....'],
  up:['.........###..','......###lla#.','......#lllg#..','.....#llggg#..','....#llg###...',
    '...#llg#g#....','..#llg#..#....','.#llg#....###.','..###..##.#lg#','.....#.#l##lg#','..##.###l##lg#','.#lg##l#g##lG#','.#lg##g#G##GG#','..##..##..###.'],
  crate:['.....####.....','...##ycyy##...','.##oyoocyoy##.','#ooyoooycyooo#','#y#ooooooyy#y#','#cy##ooyo##yo#',
    '#cyyy####yyyo#','#cyyy#bb#yyyo#','#oyyy#bb#yyyo#','#ooyyy##yyyto#','#toooyyyyootb#','.##tooootbb##.','...##ttbb##...','.....####.....'],
  wallet:['.....#####....','...##gglg#....','..#gllggg###..','.############.','#yooooooooooto#','#otybybybybytb#',
    '#otttttt######','#ottttt#oooooy#','#ottttt#oyoyoy#','#ottttt#oooooo#','#otttttt######','#tbbbbbbbbbbb#.','.############..'],
  spend:['....####....','...#wwww#...','..#ewewew#..','..#wwwwww#..','..#wwrrww#..','..#wwrrww#..','..#wrrrrw#..','..#wwrrww#..','..#wwwwww#..',
    '.##wememw#..','#aa#wwwww#..','#ua#eeeee#..','.########...'],
  star:['......#......','.....#y#.....','.....#c#.....','....#ycy#....','####yccyy####','#wcccyyyyyyy#',
    '.#cyyyyyyyo#.','..#cyyyyoo#..','..#yyyyyoo#..','..#yyyoyoo#..','.#yyoo#ooto#.','.#yo##.##oo#.','..##.....##..'],
  sun:['......#......','..#...y...#..','...y.....y...','.....###.....','....#wcy#....','...#wcyyy#...',
    '#y.#cyyyo#.y#','...#yyooo#...','....#ooo#....','.....###.....','...y.....y...','..#...y...#..','......#......'],
  0:['.........###..','.......##ycy#.','......#cwwcyo#','.....#cybccyo#','....#wcctbcoo#',
    '...#cyyccyot#.','..#cwbccyot#..','.#ccytbcyot#..','.#cwyccyot#...','#cybyyyot#....','#cytbyot#.....','#oyyyot#......','.#ooot#.......','..####........'],
  1:['....######....','....#auuu#....','....######....','...#wwwweu#...','..#wwwweenu#..','..#eeeaaaun#..','..#wwwwween#..','..#wwuwwaun#..','..#wuuuwuun#..','..#wuauwauu#..','..#wwwwweeu#..','..#uaaaaunn#..','..#nuuuunnn#..','..##########..'],
  2:['.......#..###.','......#b##llg#','......#b#gg##.','...###.##.#...','..#rrr#rrr##..','.#rppprrrrdr#.','#rpwwrrrrrrrd#','#rpwrrrrrrrdd#','#rprrrrrrrrdd#','#rrrrrrrrrddd#','.#rrrrrrrddd#.','.#drrrdrddd#..','..##dd#ddd#...','....##.###....'],
  3:['.......###...','....###w#....','...#w###.....','..#########..','.#cyyyyyoob#.','.#occcccoob#.',
    '.#yggyyoytb#.','.#ygryyoctb#.','.#yrrryyotb#.','.#yrrdyootb#.','.#yyyyyootb#.','.#oggggggGb#.','.#ggggggGGb#.','..#########..'],
  4:['........###...','.......#yyc#..','.....##yyycy#.','...##yoyyoyyy#','.##cyyyyyyccy#','#cwyoyyccyyoo#','#yyccccoooyyt#',
    '#ccooooyyoott#','#yoyyooyottot#','#oyyootttooot#','#ooottttbbb##.','#ttttbbb###...','.#######......'],
  5:['.....####.....','...##cywo##...','..#cwoyocwo#..','.#wcyoyocywo#.','.#coyoyyoyyo#.','#cyoooyyootyo#',
    '#yotttttttooy#','#otb######bto#','#yo#......#yo#','#ot#......#to#','.#tb#....#bt#.','..##......##..'],
  6:['......##...','..###.#b#..','.#llg##b#..','..###g##...','....#ll#...','...#cllg#..','...#wllg#..','..#wclllg#.','.#wcllllgG#',
    '#lcllllgGG#','#lllllgGGG#','.#gggggGG#.','..#######..'],
  7:['....####....','....#rr#....','....####....','....#wa#....','...#waau#...','..#wayyyu#..','..#wcyyyo#..','..#oyyyyo#..','..#gggggG#..','..#gwcwgG#..','..#gggggG#..','..#cyyyoo#..','..#oooooo#..','..########..'],
}
function sprite(rows,size,colors=palette) {
  const edge = Math.max(rows.length,...rows.map(row => row.length))
  const paths = {}
  rows.forEach((row,y) => [...row].forEach((ch,x) => {
    if (ch !== '.') paths[ch] = (paths[ch] || '')+'M'+x+' '+y+'h1v1h-1z'
  }))
  const shapes = Object.entries(paths).map(([k,d])=>'<path fill="'+colors[k]+'" d="'+d+'"/>').join('')
  return '<svg class="pixel" aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 '+edge+' '+edge+'" shape-rendering="crispEdges">'+shapes+'</svg>'
}
export const art = (key,size=28) => sprite(sprites[key],size)
export function avatar(id) {
  const long = id % 2 === 0
  const colors = {...palette,H:['#95452c','#514059','#dc8c38','#84644d','#503549','#34374b','#69303d','#392e36'][id],
    C:['#409567','#449fd7','#cb6090','#55988c','#df5f43','#c38e2f','#8356ae','#78aa64'][id],
    h:['#ffcb9c','#ffbe98','#ffceab','#eba478','#d99672','#ffcb9c','#ffc79e','#bd805e'][id]}
  return sprite([
    long?'.....######.....':'....####..##....',
    long?'...##HHHHHH##...':'...#HHHH##HH#...',
    '..#HHHHHHHHHH#..',
    long?'..#HttHHHHHHH#..':'..#HHHHHHHHHH#..',
    '.#HHHHHHHHHHHH#.',
    '.#HHHHH#HH#HHH#.',
    '.#HH##hsh#h##H#.',
    '.#H#hhhhhhhh#H#.',
    '.#H#h#hhhh#h#H#.',
    '.#h#h#hhhh#h#h#.',
    long?'.#H#pphhhhpp#H#.':'..##hhshhshh##..',
    long?'.#HH#hh##hh#HH#.':'...#shh##hhs#...',
    long?'.#HHH#hhhh#HHH#.':'....##hhhh##....',
    long?'.#HH##ssss##HH#.':'....##ssss##....',
    '...#CC#ww#CC#...',
    '..#CCCC##CCCC#..',
  ],56,colors)
}
