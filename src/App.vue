<script setup lang="ts">
import { shallowRef } from 'vue'
import { cars } from '../electron/catalog'
import RaceView from './RaceView.vue'

const car = shallowRef<typeof cars[number]>()
</script>

<template>
  <RaceView v-if="car" :car="car" @menu="car = undefined" />
  <main v-else>
    <small>COASTAL · НОЧНОЙ СПРИНТ</small>
    <h1>Выберите машину</h1>
    <button v-for="model in cars" :key="model.id" @click="car = model">{{ model.name }}</button>
    <p>W — газ · S — тормоз · A и D — поворот · Пробел — ручник · R — возврат</p>
  </main>
</template>
