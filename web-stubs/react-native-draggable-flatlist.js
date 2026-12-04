// Stub for react-native-draggable-flatlist on web.
//
// The real package needs react-native-reanimated and react-native-gesture-handler,
// together roughly a megabyte of JavaScript that every web visitor would have to
// download just for one feature: dragging the Library filter chips into a
// different order with a long press, which is a phone gesture. On the web the
// chips are shown in their saved order as an ordinary horizontal list.
//
// Same shape as the real component's props (renderItem gets item/index/drag/
// isActive) so library.tsx needs no web-specific branch.
const React = require('react');
const { FlatList } = require('react-native');

function DraggableFlatList({ renderItem, onDragEnd, ...rest }) {
  return React.createElement(FlatList, {
    ...rest,
    renderItem: ({ item, index }) => renderItem({ item, index, drag: () => {}, isActive: false, getIndex: () => index }),
  });
}
DraggableFlatList.displayName = 'DraggableFlatList';

module.exports = DraggableFlatList;
module.exports.default = DraggableFlatList;
